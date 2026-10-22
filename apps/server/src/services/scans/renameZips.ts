import fs from 'fs';
import path from 'path';
import pLimit from 'p-limit';
import logger from '../../util/logging/logger.js';
import { RenameReporter } from '@inkami/shared/interfaces/Jobs';
import { ScannedBook, ScannedLibrary } from '@inkami/shared/interfaces/Scans';

/**
 * Renames all .zip files in the scanned library to .cbz.
 * @param scannedLibrary - The scanned library containing series and books.
 * @param concurrencyLimit - The maximum number of concurrent rename operations.
 * @param basePath - The base path where the series library is located.
 * @param reporter - An optional reporter for progress updates.
 * @returns The updated scanned library with renamed books.
 */
export async function renameZipToCbz(
    scannedLibrary: ScannedLibrary,
    concurrencyLimit: number = 5,
    basePath: string,
    reporter: RenameReporter
): Promise<ScannedLibrary> {
    const limit = pLimit(concurrencyLimit);

    type Work = {
        seriesPath: string;
        book: ScannedBook;
        oldAbs: string;
        newAbs: string;
        newPath: string;
    };
    const work: Work[] = [];

    for (const series of scannedLibrary.series) {
        for (const book of series.books) {
            if (/\.zip$/i.test(book.path)) {
                const newPath = book.path.replace(/\.zip$/i, '.cbz');
                work.push({
                    seriesPath: series.path,
                    book,
                    oldAbs: path.join(basePath, book.path),
                    newAbs: path.join(basePath, newPath),
                    newPath,
                });
            }
        }
    }

    const total = work.length;
    reporter?.onRenameEnumerated?.(total);

    if (total === 0) return scannedLibrary;

    let done = 0;
    const tasks = work.map(({ book, oldAbs, newAbs, newPath }) =>
        limit(async () => {
            try {
                await fs.promises.rename(oldAbs, newAbs);
                book.path = newPath;
                book.path = book.path.replace(/\.zip$/i, '.cbz');
            } catch (error) {
                logger.error(`Failed to rename ${book.name} to .cbz:`, error);
            } finally {
                done += 1;
                reporter?.onRenameStep?.(done, total);
            }
        })
    );

    await Promise.all(tasks);
    return scannedLibrary;
}
