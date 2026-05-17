import path from 'path';
import fs from 'fs/promises';
import logger from '../../util/logging/logger.js';
import { countPagesInCbz, countPagesInCbr, countPagesInCbt } from './fastArchiveCounter.js';
import { Dirent } from 'fs';
import plimit from 'p-limit';
import { ScanReporter } from '../../../common/interfaces/Jobs.js';
import {
    SCANNABLE_CHAPTER_TYPES_REGEX,
    ScannedChapter,
    ScannedChapterType,
    ScannedLibrary,
    ScannedManga,
} from '../../../common/interfaces/Scans.js';
import { IMAGE_RE } from '../../util/imageIdentifier.js';
import { parseNumbersFromChapterFileName } from './chapterNumberParser.js';

/**
 * Scans the entire manga library directory for mangas and their chapters.
 * Returns a ScannedLibrary object containing all found mangas.
 *
 * @param libraryPath - The path to the manga library directory.
 * @param concurrencyLimit - The maximum number of concurrent scans for mangas.
 */
export async function scanLibrary(
    libraryPath: string,
    concurrencyLimit: number = 5,
    reporter: ScanReporter
): Promise<ScannedLibrary> {
    const startTime = Date.now();

    const dirents = await fs.readdir(libraryPath, { withFileTypes: true });
    const mangaDirs = dirents.filter((d) => d.isDirectory()).filter((d) => !d.name.startsWith('.'));
    const totalManga = mangaDirs.length;
    reporter?.onEnumerated?.(totalManga);

    const limit = plimit(concurrencyLimit);
    let scannedManga = 0;
    let scannedChapters = 0;

    const mangaResults = await Promise.all(
        mangaDirs.map((dir) =>
            limit(async () => {
                const m = await scanManga(
                    path.join(libraryPath, dir.name),
                    dir.name,
                    libraryPath,
                    concurrencyLimit
                );
                scannedManga += 1;
                if (m) scannedChapters += m.chapters.length;
                reporter?.onScanStep?.(scannedManga, totalManga, scannedChapters);
                return m;
            })
        )
    );

    const endTime = Date.now();
    logger.info(
        `Completed library scan in ${(endTime - startTime) / 1000}s: ${scannedManga} manga(s), ${scannedChapters} chapter(s) found.`
    );

    const mangas = mangaResults.filter((m): m is ScannedManga => m !== null);
    return { mangas };
}

/**
 * Scans a single manga directory for cover and chapters.
 *
 * @param mangaPath - The path to the manga directory.
 * @param mangaName - The name of the manga.
 * @param libraryPath - The path to the manga library.
 * @param concurrencyLimit - The maximum number of concurrent scans for chapters.
 */
export async function scanManga(
    mangaPath: string,
    mangaName: string,
    libraryPath: string,
    concurrencyLimit: number
): Promise<ScannedManga | null> {
    let entries = await fs.readdir(mangaPath, { withFileTypes: true });

    entries = entries.filter((e) => !e.name.startsWith('.'));

    const coverPath = findCover(entries, mangaName);
    const chapters = await scanChapters(entries, mangaName, libraryPath, concurrencyLimit);

    if (chapters.length === 0) {
        logger.warn(`No chapters found in ${mangaName}`);
        return null;
    }

    return {
        path: path.join('/', mangaName),
        name: mangaName,
        coverPath,
        chapters,
    };
}

function findCover(entries: Dirent[], mangaName: string): string | null {
    const coverEntry = entries.find(
        (e) => e.isFile() && !e.name.startsWith('.') && IMAGE_RE.test(e.name)
    );
    return coverEntry ? path.join(mangaName, coverEntry.name) : null;
}

async function scanChapters(
    entries: Dirent[],
    mangaName: string,
    libraryPath: string,
    concurrencyLimit: number
): Promise<ScannedChapter[]> {
    try {
        const limit = plimit(concurrencyLimit);

        const chapters: ScannedChapter[] = entries
            .filter((e) => !e.name.startsWith('.'))
            .filter(
                (e) => (e.isFile() && SCANNABLE_CHAPTER_TYPES_REGEX.test(e.name)) || e.isDirectory()
            )
            .map((e) => {
                const parsedName = parseNumbersFromChapterFileName(e.name);
                return {
                    name: e.name,
                    path: path.join('/', mangaName, e.name),
                    type: detectChapterType(e.name),
                    chapterNumber: parsedName.chapterNumber,
                    volumeNumber: parsedName.volumeNumber,
                    standaloneVolume: parsedName.standaloneVolume,
                    totalPages: 0,
                };
            });

        const totalPagesResults = await Promise.all(
            chapters.map((chapter) =>
                limit(async () => {
                    try {
                        return await countPages(chapter, libraryPath);
                    } catch (error) {
                        logger.error(
                            `Failed to count pages for chapter ${chapter.name} in ${mangaName}:`,
                            error
                        );
                        return 0;
                    }
                })
            )
        );

        totalPagesResults.forEach((totalPages, i) => {
            chapters[i].totalPages = totalPages;
        });

        return chapters;
    } catch (error) {
        logger.error(`Error scanning chapters in ${mangaName}:`, error);
        return [];
    }
}

async function countPages(chapter: ScannedChapter, libraryPath: string): Promise<number> {
    const fullPath = path.join(libraryPath, chapter.path);

    switch (chapter.type) {
        case ScannedChapterType.CBZ:
            try {
                const count = await countPagesInCbz(fullPath);
                return count;
            } catch (error) {
                logger.error(`Error reading ${chapter.path}:`, error);
                throw new Error(`Failed to count pages in ${chapter.path}`, {
                    cause: error,
                });
            }

        case ScannedChapterType.Folder:
            try {
                const files = await fs.readdir(fullPath);
                // Filter by image extensions without reading file contents
                const imageFiles = files.filter((f) => IMAGE_RE.test(f));
                return imageFiles.length;
            } catch (error) {
                logger.error(`Error reading folder ${chapter.path}:`, error);
                throw new Error(`Failed to read folder ${chapter.path}`, {
                    cause: error,
                });
            }

        case ScannedChapterType.CBR:
            try {
                const count = await countPagesInCbr(fullPath);
                return count;
            } catch (error) {
                logger.error(`Error reading CBR ${chapter.path}:`, error);
                throw new Error(`Failed to count pages in ${chapter.path}`, { cause: error });
            }

        case ScannedChapterType.CBT:
            try {
                const count = await countPagesInCbt(fullPath);
                return count;
            } catch (error) {
                logger.error(`Error reading CBT ${chapter.path}:`, error);
                throw new Error(`Failed to count pages in ${chapter.path}`, { cause: error });
            }

        default:
            return 0;
    }
}

/**
 * Detects chapter type from filename.
 */
function detectChapterType(fileName: string): ScannedChapterType {
    if (fileName.endsWith('.cbz') || fileName.endsWith('.zip')) return ScannedChapterType.CBZ;
    if (fileName.endsWith('.cbr') || fileName.endsWith('.rar')) return ScannedChapterType.CBR;
    if (fileName.endsWith('.cbt') || fileName.endsWith('.tar')) return ScannedChapterType.CBT;
    if (fileName.endsWith('.pdf')) return ScannedChapterType.PDF;
    return ScannedChapterType.Folder;
}
