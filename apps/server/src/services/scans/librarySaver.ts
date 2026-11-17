import pLimit from 'p-limit';
import { ContentRating, defaultReadingDirection } from '@inkami/shared/interfaces/SeriesAttributes';
import logger from '../../util/logging/logger.js';
import { sequelize } from '../../db/sequelize.js';
import { db } from '../../db/initDatabase.js';
import { indexSeries } from '../../services/meiliIndex.js';
import { SeriesSaveReporter, SaveReporter } from '@inkami/shared/interfaces/Jobs';
import { extractImagesFromCbz } from '../fileExtractors/cbzFileExtractor.js';
import { listCbrPages, readCbrEntry } from '../fileExtractors/cbrFileExtractor.js';
import fs from 'fs';
import path from 'path';
import { ScannedBook, ScannedLibrary, ScannedSeries } from '@inkami/shared/interfaces/Scans';
import { associateTagsWithSeries } from '../../util/tagManagement.js';
import sharp from 'sharp';
import { pipeline } from 'stream/promises';
import os from 'os';
import { isImageName } from '../../util/imageIdentifier.js';
import { MetadataService } from '../MetadataService.js';
import { SeriesMetadata } from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import {
    BOOK_COVER_HEIGHT,
    BOOK_COVER_WIDTH,
    SERIES_COVER_HEIGHT,
    SERIES_COVER_WIDTH,
    SHARP_QUALITY,
} from '../../util/optimisedCoverConstants.js';
import { CoverPathService } from '../CoverPathService.js';
import { downloadSeriesCover } from '../downloadCover.js';
import { listCbtPages, openCbtPage } from '../fileExtractors/cbtFileExtractor.js';
import { meiliClient } from '../meilisearch.js';
import { generateBookId, generateSeriesId } from '../../util/idMaker.js';
import { computeSortKey } from '../bookOrder.js';
import { ShelfFolder } from '../shelves.js';

sharp.concurrency(Math.max(1, Math.floor(os.cpus().length / 2)));
sharp.cache({ memory: 100, files: 200, items: 200 });

type FetchAllResult = {
    series: ScannedSeries;
    metadata: SeriesMetadata | null;
}[];

/**
 * Saves the scanned library of one shelf folder to the database.
 * @param scannedLibrary The scanned library object containing series and books to save.
 * @param folder The shelf folder that was scanned.
 * @param concurrency The number of concurrent operations to perform when fetching metadata.
 * @param reporter An optional reporter object to report progress.
 */

export async function saveScannedLibrary(
    scannedLibrary: ScannedLibrary,
    folder: ShelfFolder,
    metadataService: MetadataService,
    concurrency: number = 5,
    saveBookCoversSeparately: boolean = false,
    createOptimisedSeriesCovers: boolean = false,
    reporter?: SaveReporter
) {
    const seriesList = scannedLibrary.series;

    const existingTitles = new Set(
        (
            await db.Series.findAll({
                where: { folder_id: folder.id },
                attributes: ['title'],
                raw: true,
            })
        ).map((m: any) => m.title as string)
    );

    // Phase: metadata
    const metaTotal = seriesList.filter((m) => !existingTitles.has(m.name)).length;
    let metaDone = 0;

    logger.info(
        `Fetching metadata for ${metaTotal} new series, skipping ${seriesList.length - metaTotal} existing.`
    );

    const seriesMetadataResults = await fetchAllMetadata(
        seriesList,
        existingTitles,
        concurrency,
        metadataService,
        () => {
            metaDone += 1;
            reporter?.onMetadataStep?.(metaDone, metaTotal);
        }
    );

    // Phase: writing
    let totalBooks = 0;
    for (const { series } of seriesMetadataResults) totalBooks += series.books.length;

    let saved = 0;
    await saveSeriesAndBooks(
        seriesMetadataResults,
        folder,
        concurrency,
        saveBookCoversSeparately,
        createOptimisedSeriesCovers,
        () => {
            saved += 1;
            reporter?.onWriteStep?.(saved, totalBooks);
        }
    );
}

/**
 * Fetches metadata for all new series in the scanned library concurrently.
 * @param seriesList Array of scanned series to fetch metadata for.
 * @param existingTitles Titles of series that already exist. These get no metadata.
 * @param concurrency The number of concurrent metadata fetch operations to perform.
 * @returns A promise that resolves to an array of objects containing series and their metadata.
 */
async function fetchAllMetadata(
    seriesList: ScannedSeries[],
    existingTitles: Set<string>,
    concurrency: number,
    metadataService: MetadataService,
    onOne?: () => void
): Promise<FetchAllResult> {
    const limit = pLimit(concurrency);
    const promises = seriesList.map((series) =>
        limit(async () => {
            if (existingTitles.has(series.name)) return { series, metadata: null };
            const metadata = await metadataService.fetchMetadata(series.name).catch((e) => {
                logger.warn('metadata fetch failed for %s: %s', series.name, e?.message || e);
                return null;
            });
            onOne?.();
            return { series, metadata };
        })
    );
    return Promise.all(promises);
}

/**
 * Saves series and their books to the database.
 * @param seriesMetadataResults An array of objects containing series and their metadata.
 */
async function saveSeriesAndBooks(
    results: FetchAllResult,
    folder: ShelfFolder,
    concurrencyLimit: number,
    saveBookCoversSeparately: boolean,
    createOptimisedSeriesCovers: boolean,
    onBookSaved?: () => void
) {
    const transaction = await sequelize.transaction();
    const coverLimit = pLimit(concurrencyLimit);
    // Covers are created after the commit, since downloading a cover needs the series to be visible outside of the transaction.
    const coverTasks: (() => Promise<void>)[] = [];

    try {
        const indexedSeriesIds: string[] = [];
        const postCommitTagTasks: { seriesId: string; tags: string[] | undefined | null }[] = [];

        for (const { series, metadata } of results) {
            const existingSeries = await findOrCreateSeries(
                series,
                folder.id,
                metadata,
                transaction
            );

            // collect tags to apply after the main transaction commits
            if (metadata?.tags && metadata.tags.length > 0) {
                postCommitTagTasks.push({
                    seriesId: existingSeries.getDataValue('id'),
                    tags: metadata.tags,
                });
            }

            if (createOptimisedSeriesCovers && (series.coverPath || metadata?.coverUrl)) {
                coverTasks.push(async () => {
                    try {
                        if (series.coverPath) {
                            await saveOptimisedSeriesCover(
                                existingSeries.getDataValue('id'),
                                path.join(folder.path, series.coverPath)
                            );
                        } else if (metadata?.coverUrl) {
                            await downloadSeriesCover(
                                metadata.coverUrl,
                                existingSeries.getDataValue('id')
                            );
                        }
                    } catch (err) {
                        logger.error(
                            `Error saving series cover with id '${existingSeries.getDataValue('id')}' and cover path '${series.coverPath ?? metadata?.coverUrl}':`,
                            err
                        );
                    }
                });
            }

            for (const book of series.books) {
                const bookId = await saveBookIfNeeded(
                    book,
                    existingSeries.getDataValue('id'),
                    transaction
                );
                onBookSaved?.();

                if (saveBookCoversSeparately) {
                    coverTasks.push(async () => {
                        try {
                            await saveBookCover(book, bookId, folder.path);
                        } catch (err) {
                            logger.error(`Error saving book cover for book ${bookId}:`, err);
                        }
                    });
                }
            }

            indexedSeriesIds.push(existingSeries.getDataValue('id'));
        }

        await transaction.commit();

        await Promise.all(coverTasks.map((task) => coverLimit(task)));

        if (postCommitTagTasks.length > 0) {
            const tagConcurrency = Math.max(1, Math.min(concurrencyLimit, 5));
            const tagLimit = pLimit(tagConcurrency);
            const tagTasks = postCommitTagTasks.map(({ seriesId, tags }) =>
                tagLimit(async () => {
                    try {
                        await associateTagsWithSeries(seriesId, tags);
                    } catch (err) {
                        logger.warn(
                            `Post-commit tag association failed for ${seriesId}: ${(err as any)?.message || err}`
                        );
                    }
                })
            );

            try {
                await Promise.all(tagTasks);
            } catch (err) {
                logger.error('Error running post-commit tag tasks:', err);
            }
        }

        if (meiliClient) {
            try {
                const indexLimit = pLimit(5);
                const indexTasks = indexedSeriesIds.map((id) => indexLimit(() => indexSeries(id)));
                await Promise.all(indexTasks);
                logger.info(`Indexed ${indexedSeriesIds.length} series to Meili after scan.`);
            } catch (err) {
                logger.error('Error indexing series after scan:', err);
            }
        }
    } catch (error) {
        await transaction.rollback();
        logger.error('Error saving scanned library:', error);
        throw error;
    }
}

/**
 * Save an optimised series cover in webp format.
 * @param seriesId The ID of the series.
 * @param coverPath The absolute path to the original cover image.
 * @returns A promise that resolves when the cover has been saved.
 */
async function saveOptimisedSeriesCover(seriesId: string, coverPath: string | null) {
    if (!coverPath) return;

    const outPath = await CoverPathService.getSeriesCoverPath(seriesId);

    try {
        await fs.promises.access(outPath, fs.constants.F_OK);
        return;
    } catch {
        // not exists
    }

    const readStream = fs.createReadStream(coverPath);

    const transformer = sharp()
        .resize(SERIES_COVER_WIDTH, SERIES_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
        .webp({ quality: SHARP_QUALITY, effort: 4, smartSubsample: true });

    const writeStream = fs.createWriteStream(outPath, { flags: 'wx' }); // 'wx' fails if file exists

    try {
        await pipeline(readStream, transformer, writeStream);
    } catch (err) {
        try {
            await fs.promises.unlink(outPath);
        } catch {
            // ignore
        }
        throw err;
    }
}

/**
 * Save the cover image of a book in the covers directory.
 * @param book The scanned book.
 * @param bookId The ID of the book to which the cover image belongs.
 * @param folderPath The path of the shelf folder the book path is relative to.
 * @returns A promise that resolves when the cover image has been saved.
 */
async function saveBookCover(book: ScannedBook, bookId: string, folderPath: string) {
    if (book.coverPath) {
        await linkPrerenderedBookCover(book.coverPath, bookId);
        return;
    }

    if (book.format === 'folder') {
        const images = await fs.promises.readdir(path.join(folderPath, book.path));
        const imageFiles = images.filter(isImageName);
        if (imageFiles.length === 0) return;
        imageFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

        const coverPath = await CoverPathService.getBookCoverPath(bookId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const readStream = fs.createReadStream(path.join(folderPath, book.path, imageFiles[0]));

        const transformer = sharp()
            .resize(BOOK_COVER_WIDTH, BOOK_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
            .webp({ quality: SHARP_QUALITY, effort: 4, smartSubsample: true });

        const writeStream = fs.createWriteStream(coverPath, { flags: 'wx' }); // 'wx' fails if file exists

        try {
            await pipeline(readStream, transformer, writeStream);
        } catch (err) {
            try {
                await fs.promises.unlink(coverPath);
            } catch {
                // ignore
            }
            throw err;
        }
        return;
    }

    if (book.format === 'cbz') {
        const images = await extractImagesFromCbz(path.join(folderPath, book.path));
        if (!images || images.length === 0) return;

        const coverPath = await CoverPathService.getBookCoverPath(bookId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const readStream = images[0].stream();

        const transformer = sharp()
            .resize(BOOK_COVER_WIDTH, BOOK_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
            .webp({ quality: SHARP_QUALITY, effort: 4, smartSubsample: true });

        const writeStream = fs.createWriteStream(coverPath, { flags: 'wx' }); // 'wx' fails if file exists

        try {
            await pipeline(readStream, transformer, writeStream);
        } catch (err) {
            try {
                await fs.promises.unlink(coverPath);
            } catch {
                // ignore
            }
            throw err;
        }
        return;
    }

    if (book.format === 'cbr') {
        const bookPath = path.join(folderPath, book.path);
        const { pages } = await listCbrPages(bookPath);
        if (pages.length === 0) return;

        const coverPath = await CoverPathService.getBookCoverPath(bookId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const cover = await sharp(
            await readCbrEntry(bookPath, pages[0].name, { useSolidCache: false })
        )
            .resize(BOOK_COVER_WIDTH, BOOK_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
            .webp({ quality: SHARP_QUALITY, effort: 4, smartSubsample: true })
            .toBuffer();

        await fs.promises.writeFile(coverPath, cover, { flag: 'wx' }).catch((err) => {
            if (err?.code !== 'EEXIST') throw err;
        });
        return;
    }

    if (book.format === 'cbt') {
        const bookPath = path.join(folderPath, book.path);
        const pages = await listCbtPages(bookPath);
        if (!pages || pages.length === 0) return;

        const coverPath = await CoverPathService.getBookCoverPath(bookId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const readStream = openCbtPage(bookPath, pages[0]);

        const transformer = sharp()
            .resize(BOOK_COVER_WIDTH, BOOK_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
            .webp({ quality: SHARP_QUALITY, effort: 4, smartSubsample: true });

        const writeStream = fs.createWriteStream(coverPath, { flags: 'wx' }); // 'wx' fails if file exists

        try {
            await pipeline(readStream, transformer, writeStream);
        } catch (err) {
            try {
                await fs.promises.unlink(coverPath);
            } catch {
                // ignore
            }
            throw err;
        }
        return;
    }

    throw new Error(`Unsupported book format for cover extraction: ${book.format}`);
}

/**
 * Links a cover pre-rendered by the Go scanner to the book's cover path.
 * Falls back to copying if hard links aren't supported.
 * @param sourcePath The absolute path of the pre-rendered cover.
 * @param bookId The ID of the book to which the cover image belongs.
 */
async function linkPrerenderedBookCover(sourcePath: string, bookId: string) {
    const coverPath = await CoverPathService.getBookCoverPath(bookId);

    try {
        await fs.promises.link(sourcePath, coverPath);
    } catch (err: any) {
        if (err?.code === 'EEXIST') return;
        await fs.promises.copyFile(sourcePath, coverPath, fs.constants.COPYFILE_EXCL).catch((e) => {
            if (e?.code !== 'EEXIST') throw e;
        });
    }
}

/**
 * Save a book if it doesn't already exist in the database. Existing books are left alone,
 * so manual edits to their numbers survive a rescan.
 * @param book The book to save.
 * @param seriesId The ID of the series to which the book belongs.
 * @param transaction The database transaction to use for the operation.
 * @returns The ID of the saved or existing book.
 */
async function saveBookIfNeeded(
    book: ScannedBook,
    seriesId: string,
    transaction: any
): Promise<string> {
    const existingBook = await db.Books.findOne({
        where: { series_id: seriesId, file_path: book.path },
        transaction,
    });

    if (existingBook) return existingBook.getDataValue('id');

    const numbers = {
        kind: book.kind,
        volume_number: book.volumeNumber ?? null,
        chapter_start: book.chapterStart ?? null,
        chapter_end: book.chapterEnd ?? null,
    };

    return (
        await db.Books.create(
            {
                id: generateBookId(),
                series_id: seriesId,
                ...numbers,
                sort_key: computeSortKey(numbers),
                file_path: book.path,
                format: book.format,
                total_pages: book.totalPages,
            },
            { transaction, returning: true }
        )
    ).getDataValue('id');
}

/**
 * Find an existing series by title in a shelf folder, or create it if it doesn't exist.
 * @param series The scanned series object
 * @param folderId The ID of the shelf folder the series is in.
 * @param metadata The metadata for the series, if available.
 * @param transaction The database transaction to use for the operation.
 */
async function findOrCreateSeries(
    series: ScannedSeries,
    folderId: number,
    metadata: SeriesMetadata | null,
    transaction: any
) {
    let existingSeries = await db.Series.findOne({
        where: { folder_id: folderId, title: series.name },
        transaction,
    });

    if (!existingSeries) {
        existingSeries = await db.Series.create(
            {
                id: generateSeriesId(),
                folder_id: folderId,
                title: series.name,
                alt_title: metadata?.altTitle || null,
                cover: series.coverPath,
                author: metadata?.author || null,
                artist: metadata?.artist || null,
                description: metadata?.description || null,
                status: metadata?.status || null,
                type: metadata?.type ?? null,
                reading_direction: defaultReadingDirection(metadata?.type),
                content_rating: metadata?.contentRating || null,
                nsfw: isContentRatingNSFW(metadata?.contentRating),
                ...metadata?.externalIds,
            },
            { transaction }
        );
    }

    return existingSeries;
}

/**
 * Save scanned books for a series. This is intended for use when a specific series gets rescanned
 * @param seriesId The ID of the series to which the books belong.
 * @param books The array of scanned books to save.
 * @param folderPath The path of the shelf folder the book paths are relative to.
 * @param reporter Optional reporter for progress updates.
 */
export async function saveSeriesBooks(
    seriesId: string,
    books: ScannedBook[],
    folderPath: string,
    concurrencyLimit: number = 5,
    saveBookCoversSeparately: boolean = false,
    reporter?: SeriesSaveReporter
) {
    const transaction = await sequelize.transaction();
    const coverTasks: { book: ScannedBook; bookId: string }[] = [];

    try {
        let saved = 0;
        const total = books.length;

        for (const book of books) {
            const bookId = await saveBookIfNeeded(book, seriesId, transaction);
            if (saveBookCoversSeparately) coverTasks.push({ book, bookId });
            saved += 1;
            reporter?.onWriteStep?.(saved, total);
        }

        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        logger.error('Error saving series books:', error);
        throw error;
    }

    const coverLimit = pLimit(concurrencyLimit);
    await Promise.all(
        coverTasks.map(({ book, bookId }) =>
            coverLimit(async () => {
                try {
                    await saveBookCover(book, bookId, folderPath);
                } catch (err) {
                    logger.error(`Error saving book cover for book ${bookId}:`, err);
                }
            })
        )
    );
}

function isContentRatingNSFW(contentRating?: ContentRating | null): boolean {
    if (!contentRating) return false;
    return contentRating === 'pornographic' || contentRating === 'erotica';
}
