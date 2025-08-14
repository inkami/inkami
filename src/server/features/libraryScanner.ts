import path from "path";
import fs from "fs/promises";
import logger from "../util/logging/logger.js";
import { extractImagesFromCbz } from "./cbzFileExtractor.js";

export enum ChapterType {
    CBZ = "cbz",
    CBR = "cbr",
    Folder = "folder",
}

export interface ScannedLibrary {
    mangas: {
        path: string;
        name: string;
        coverPath: string | null;
        chapters: {
            name: string;
            path: string;
            type: ChapterType;
            chapterNumber: number;
            volumeNumber?: number;
            totalPages: number;
        }[];
    }[];
}

/**
 * Scans the manga library directory and returns a structured representation of the mangas and their chapters.
 * @param libraryPath Path to the manga library directory.
 * @returns A promise that resolves to a ScannedLibrary object containing the scanned mangas and their chapters.
 */
export async function scanLibrary(
    libraryPath: string
): Promise<ScannedLibrary> {
    const mangas: ScannedLibrary["mangas"] = [];

    const mangaDirs = await fs.readdir(libraryPath, { withFileTypes: true });

    for (const mangaDir of mangaDirs) {
        if (!mangaDir.isDirectory()) continue;

        const mangaPath = path.join(libraryPath, mangaDir.name);
        const entries = await fs.readdir(mangaPath, { withFileTypes: true });

        // Assume first image file is the cover
        const coverEntry = entries.find(
            (e) => e.isFile() && /\.(jpg|jpeg|png|webp)$/i.test(e.name)
        );
        const coverPath = coverEntry
            ? path.join(mangaDir.name, coverEntry.name)
            : null;

        const chapters = entries
            .filter(
                (e) =>
                    (e.isFile() && /\.(cbz|cbr)$/i.test(e.name)) ||
                    e.isDirectory()
            )
            .map((e) => ({
                name: e.name,
                path: path.join("/", mangaDir.name, e.name),
                type: detectChapterType(e.name),
                ...parseNumbersFromName(e.name),
                totalPages: 0,
            }));

        if (chapters.length === 0) {
            logger.warn(`No chapters found in ${mangaDir.name}`);
            continue;
        }

        for (let chapter of chapters) {
            switch (chapter.type) {
                case ChapterType.CBZ:
                case ChapterType.CBR: {
                    try {
                        const files = await extractImagesFromCbz(
                            path.join(libraryPath, chapter.path)
                        );
                        if (files === null) {
                            logger.warn(
                                `No valid images found in ${chapter.path}`
                            );
                            chapter.totalPages = 0;
                            break;
                        }
                        chapter.totalPages = files.length;
                    } catch (error) {
                        logger.error(`Error reading ${chapter.path}:`, error);
                        chapter.totalPages = 0;
                    }
                    break;
                }
                case ChapterType.Folder: {
                    try {
                        const folderPath = path.join(libraryPath, chapter.path);
                        const files = await fs.readdir(folderPath);
                        chapter.totalPages = files.length;
                    } catch (error) {
                        logger.error(
                            `Error reading folder ${chapter.path}:`,
                            error
                        );
                        chapter.totalPages = 0;
                    }
                    break;
                }
            }
        }

        mangas.push({
            path: path.join("/", mangaDir.name),
            name: mangaDir.name,
            coverPath,
            chapters,
        });
    }

    return { mangas };
}

/**
 * Detects chapter type from filename.
 * This is just a stub — adjust as needed.
 */
function detectChapterType(fileName: string): ChapterType {
    if (fileName.endsWith(".cbz")) {
        return ChapterType.CBZ;
    } else if (fileName.endsWith(".cbr")) {
        return ChapterType.CBR;
    } else {
        return ChapterType.Folder;
    }
}

/**
 * Attempts to parse chapter and optional volume number from a filename.
 * Examples matched:
 *  - "One Piece v101 ch1012.cbz"
 *  - "Vol.05 Ch.012.cbr"
 *  - "Berserk 362.cbz"
 */
function parseNumbersFromName(name: string): {
    chapterNumber: number;
    volumeNumber?: number;
} {
    const baseName = name.replace(/\.(zip|rar|cbz|cbr|pdf)$/i, "").trim();

    let volumeNumber: number | undefined;
    let chapterNumber: number = NaN;

    const volMatch = baseName.match(/(?:v|vol|volume)\.?\s*(\d+)/i);
    if (volMatch) volumeNumber = parseInt(volMatch[1], 10);

    const chMatch = baseName.match(/(?:ch|chapter)\D*(\d+(?:\.\d+)?)/i);
    if (chMatch) {
        chapterNumber = parseFloat(chMatch[1]);
    } else {
        const numMatch = baseName.match(/(\d+(?:\.\d+)?)$/);
        if (numMatch) chapterNumber = parseFloat(numMatch[1]);
    }

    return { chapterNumber, volumeNumber };
}
