import path from 'path';
import fs from 'fs/promises';
import logger from '../../util/logging/logger.js';
import { countPagesInCbz, countPagesInCbr, countPagesInCbt } from './fastArchiveCounter.js';
import { Dirent } from 'fs';
import plimit from 'p-limit';
import { ScanReporter } from '@inkami/shared/interfaces/Jobs';
import {
    SCANNABLE_BOOK_FORMATS_REGEX,
    ScannedBook,
    ScannedBookFormat,
    ScannedLibrary,
    ScannedManga,
} from '@inkami/shared/interfaces/Scans';
import { IMAGE_RE } from '../../util/imageIdentifier.js';
import { parseBookFileName } from './bookNameParser.js';

/**
 * Scans the entire manga library directory for mangas and their books.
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
    let scannedBooks = 0;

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
                if (m) scannedBooks += m.books.length;
                reporter?.onScanStep?.(scannedManga, totalManga, scannedBooks);
                return m;
            })
        )
    );

    const endTime = Date.now();
    logger.info(
        `Completed library scan in ${(endTime - startTime) / 1000}s: ${scannedManga} manga(s), ${scannedBooks} book(s) found.`
    );

    const mangas = mangaResults.filter((m): m is ScannedManga => m !== null);
    return { mangas };
}

/**
 * Scans a single manga directory for cover and books.
 *
 * @param mangaPath - The path to the manga directory.
 * @param mangaName - The name of the manga.
 * @param libraryPath - The path to the manga library.
 * @param concurrencyLimit - The maximum number of concurrent scans for books.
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
    const books = await scanBooks(entries, mangaName, libraryPath, concurrencyLimit);

    if (books.length === 0) {
        logger.warn(`No books found in ${mangaName}`);
        return null;
    }

    return {
        path: path.join('/', mangaName),
        name: mangaName,
        coverPath,
        books,
    };
}

function findCover(entries: Dirent[], mangaName: string): string | null {
    const coverEntry = entries.find(
        (e) => e.isFile() && !e.name.startsWith('.') && IMAGE_RE.test(e.name)
    );
    return coverEntry ? path.join(mangaName, coverEntry.name) : null;
}

async function scanBooks(
    entries: Dirent[],
    mangaName: string,
    libraryPath: string,
    concurrencyLimit: number
): Promise<ScannedBook[]> {
    try {
        const limit = plimit(concurrencyLimit);

        const books: ScannedBook[] = entries
            .filter((e) => !e.name.startsWith('.'))
            .filter(
                (e) => (e.isFile() && SCANNABLE_BOOK_FORMATS_REGEX.test(e.name)) || e.isDirectory()
            )
            .map((e) => ({
                name: e.name,
                path: path.join('/', mangaName, e.name),
                format: detectBookFormat(e.name),
                ...parseBookFileName(e.name),
                totalPages: 0,
            }));

        const totalPagesResults = await Promise.all(
            books.map((book) =>
                limit(async () => {
                    try {
                        return await countPages(book, libraryPath);
                    } catch (error) {
                        logger.error(
                            `Failed to count pages for book ${book.name} in ${mangaName}:`,
                            error
                        );
                        return 0;
                    }
                })
            )
        );

        totalPagesResults.forEach((totalPages, i) => {
            books[i].totalPages = totalPages;
        });

        return books;
    } catch (error) {
        logger.error(`Error scanning books in ${mangaName}:`, error);
        return [];
    }
}

async function countPages(book: ScannedBook, libraryPath: string): Promise<number> {
    const fullPath = path.join(libraryPath, book.path);

    switch (book.format) {
        case ScannedBookFormat.CBZ:
            try {
                const count = await countPagesInCbz(fullPath);
                return count;
            } catch (error) {
                logger.error(`Error reading ${book.path}:`, error);
                throw new Error(`Failed to count pages in ${book.path}`, {
                    cause: error,
                });
            }

        case ScannedBookFormat.Folder:
            try {
                const files = await fs.readdir(fullPath);
                // Filter by image extensions without reading file contents
                const imageFiles = files.filter((f) => IMAGE_RE.test(f));
                return imageFiles.length;
            } catch (error) {
                logger.error(`Error reading folder ${book.path}:`, error);
                throw new Error(`Failed to read folder ${book.path}`, {
                    cause: error,
                });
            }

        case ScannedBookFormat.CBR:
            try {
                const count = await countPagesInCbr(fullPath);
                return count;
            } catch (error) {
                logger.error(`Error reading CBR ${book.path}:`, error);
                throw new Error(`Failed to count pages in ${book.path}`, { cause: error });
            }

        case ScannedBookFormat.CBT:
            try {
                const count = await countPagesInCbt(fullPath);
                return count;
            } catch (error) {
                logger.error(`Error reading CBT ${book.path}:`, error);
                throw new Error(`Failed to count pages in ${book.path}`, { cause: error });
            }

        default:
            return 0;
    }
}

/**
 * Detects book format from filename.
 */
function detectBookFormat(fileName: string): ScannedBookFormat {
    if (fileName.endsWith('.cbz') || fileName.endsWith('.zip')) return ScannedBookFormat.CBZ;
    if (fileName.endsWith('.cbr') || fileName.endsWith('.rar')) return ScannedBookFormat.CBR;
    if (fileName.endsWith('.cbt') || fileName.endsWith('.tar')) return ScannedBookFormat.CBT;
    if (fileName.endsWith('.pdf')) return ScannedBookFormat.PDF;
    return ScannedBookFormat.Folder;
}
