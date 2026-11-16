import path from 'path';
import { ScannedBook, ScannedBookFormat } from '@inkami/shared/interfaces/Scans';
import { listCbrPages, unsupportedCbrReason } from '../fileExtractors/cbrFileExtractor.js';
import logger from '../../util/logging/logger.js';

/**
 * Counts the pages of the CBR books in `books` and drops the ones that can't be streamed
 * at all (multi-volume or encrypted), logging a warning for each.
 */
export async function prepareCbrBooks(
    books: ScannedBook[],
    libraryPath: string
): Promise<ScannedBook[]> {
    const kept: ScannedBook[] = [];

    for (const book of books) {
        if (book.format !== ScannedBookFormat.CBR) {
            kept.push(book);
            continue;
        }

        try {
            const listing = await listCbrPages(path.join(libraryPath, book.path));
            const reason = unsupportedCbrReason(listing);
            if (reason) {
                logger.warn(`Skipping ${book.path}: ${reason} is not supported.`);
                continue;
            }
            book.totalPages = listing.pages.length;
            kept.push(book);
        } catch (error) {
            logger.warn(`Skipping ${book.path}: could not read RAR archive.`, error);
        }
    }

    return kept;
}
