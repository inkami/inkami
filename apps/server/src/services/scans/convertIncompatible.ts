import { ConversionReporter } from '@inkami/shared/interfaces/Jobs';
import {
    directlySupportedBookFormats,
    ScannedBookFormat,
    ScannedLibrary,
} from '@inkami/shared/interfaces/Scans';
import pLimit from 'p-limit';
import logger from '../../util/logging/logger.js';
import path from 'path';
import { convertRarLikeToCbz } from '../rarlikeToCbz.js';
import fs from 'fs/promises';

export async function convertIncompatibleBooks(
    scannedLibrary: ScannedLibrary,
    concurrencyLimit: number = 5,
    deleteOriginalAfterConversion: boolean,
    basePath: string,
    reporter?: ConversionReporter
): Promise<ScannedLibrary> {
    const allBooks = scannedLibrary.mangas.flatMap((m) => m.books);
    const incompatibleBooks = allBooks.filter(
        (book) => !directlySupportedBookFormats.includes(book.format)
    );

    const total = incompatibleBooks.length;
    if (total === 0) {
        reporter?.onConversionEnumerated?.(0);
        return scannedLibrary;
    }

    reporter?.onConversionEnumerated?.(total);

    const limit = pLimit(concurrencyLimit);

    let done = 0;
    await Promise.all(
        incompatibleBooks.map((book) =>
            limit(async () => {
                const fullPath = path.join(basePath, book.path);

                try {
                    switch (book.format) {
                        case ScannedBookFormat.CBR: {
                            await convertRarLikeToCbz(fullPath);
                            const newRelPath = book.path.replace(/\.(cbr|rar)$/i, '.cbz');
                            book.path = newRelPath;
                            book.format = ScannedBookFormat.CBZ;

                            if (deleteOriginalAfterConversion) {
                                try {
                                    await fs.unlink(fullPath);
                                } catch (unlinkErr) {
                                    logger.warn(
                                        `Failed to delete original file after conversion: ${fullPath}`,
                                        unlinkErr
                                    );
                                }
                            }
                            break;
                        }

                        case ScannedBookFormat.PDF:
                            // TODO: Implement PDF to CBZ conversion
                            throw new Error('PDF conversion not implemented yet');

                        default:
                            logger.warn(`Unsupported book type for conversion: ${book.format}`);
                    }
                } catch (error) {
                    logger.error(`Error converting book ${book.path}:`, error);
                } finally {
                    done += 1;
                    reporter?.onConversionStep?.(done, total);
                }
            })
        )
    );

    logger.info(`Converted ${done} incompatible books to CBZ.`);
    return scannedLibrary;
}
