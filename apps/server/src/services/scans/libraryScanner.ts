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
    ScannedSeries,
} from '@inkami/shared/interfaces/Scans';
import { IMAGE_RE } from '../../util/imageIdentifier.js';
import { parseBookFileName } from './bookNameParser.js';

/**
 * Scans the entire series library directory for series and their books.
 * Returns a ScannedLibrary object containing all found series.
 *
 * @param libraryPath - The path to the series library directory.
 * @param concurrencyLimit - The maximum number of concurrent scans for series.
 */
export async function scanLibrary(
    libraryPath: string,
    concurrencyLimit: number = 5,
    reporter: ScanReporter
): Promise<ScannedLibrary> {
    const startTime = Date.now();

    const dirents = await fs.readdir(libraryPath, { withFileTypes: true });
    const seriesDirs = dirents
        .filter((d) => d.isDirectory())
        .filter((d) => !d.name.startsWith('.'));
    const totalSeries = seriesDirs.length;
    reporter?.onEnumerated?.(totalSeries);

    const limit = plimit(concurrencyLimit);
    let scannedSeries = 0;
    let scannedBooks = 0;

    const seriesResults = await Promise.all(
        seriesDirs.map((dir) =>
            limit(async () => {
                const m = await scanSeries(
                    path.join(libraryPath, dir.name),
                    dir.name,
                    libraryPath,
                    concurrencyLimit
                );
                scannedSeries += 1;
                if (m) scannedBooks += m.books.length;
                reporter?.onScanStep?.(scannedSeries, totalSeries, scannedBooks);
                return m;
            })
        )
    );

    const endTime = Date.now();
    logger.info(
        `Completed library scan in ${(endTime - startTime) / 1000}s: ${scannedSeries} series, ${scannedBooks} book(s) found.`
    );

    const seriesList = seriesResults.filter((m): m is ScannedSeries => m !== null);
    return { series: seriesList };
}

/**
 * Scans a single series directory for cover and books.
 *
 * @param seriesPath - The path to the series directory.
 * @param seriesName - The name of the series.
 * @param libraryPath - The path to the series library.
 * @param concurrencyLimit - The maximum number of concurrent scans for books.
 */
export async function scanSeries(
    seriesPath: string,
    seriesName: string,
    libraryPath: string,
    concurrencyLimit: number
): Promise<ScannedSeries | null> {
    let entries = await fs.readdir(seriesPath, { withFileTypes: true });

    entries = entries.filter((e) => !e.name.startsWith('.'));

    const coverPath = findCover(entries, seriesName);
    const books = await scanBooks(entries, seriesName, libraryPath, concurrencyLimit);

    if (books.length === 0) {
        logger.warn(`No books found in ${seriesName}`);
        return null;
    }

    return {
        path: path.join('/', seriesName),
        name: seriesName,
        coverPath,
        books,
    };
}

function findCover(entries: Dirent[], seriesName: string): string | null {
    const coverEntry = entries.find(
        (e) => e.isFile() && !e.name.startsWith('.') && IMAGE_RE.test(e.name)
    );
    return coverEntry ? path.join(seriesName, coverEntry.name) : null;
}

async function scanBooks(
    entries: Dirent[],
    seriesName: string,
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
                path: path.join('/', seriesName, e.name),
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
                            `Failed to count pages for book ${book.name} in ${seriesName}:`,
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
        logger.error(`Error scanning books in ${seriesName}:`, error);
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
