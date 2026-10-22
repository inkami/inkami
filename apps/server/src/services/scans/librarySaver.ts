import pLimit from 'p-limit';
import { ContentRating } from '@inkami/shared/interfaces/MangaAttributes';
import logger from '../../util/logging/logger.js';
import { sequelize } from '../../db/sequelize.js';
import { db } from '../../db/initDatabase.js';
import { indexManga } from '../../services/meiliIndex.js';
import { MangaSaveReporter, SaveReporter } from '@inkami/shared/interfaces/Jobs';
import { extractImagesFromCbz } from '../fileExtractors/cbzFileExtractor.js';
import fs from 'fs';
import path from 'path';
import { ScannedBook, ScannedLibrary, ScannedManga } from '@inkami/shared/interfaces/Scans';
import { associateTagsWithManga } from '../../util/tagManagement.js';
import sharp from 'sharp';
import { pipeline } from 'stream/promises';
import os from 'os';
import { isImageName } from '../../util/imageIdentifier.js';
import { MetadataService } from '../MetadataService.js';
import { MangaMetadata } from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import {
    BOOK_COVER_HEIGHT,
    BOOK_COVER_WIDTH,
    MANGA_COVER_HEIGHT,
    MANGA_COVER_WIDTH,
    SHARP_QUALITY,
} from '../../util/optimisedCoverConstants.js';
import { CoverPathService } from '../CoverPathService.js';
import { downloadMangaCover } from '../downloadCover.js';
import { extractImagesFromCbt } from '../fileExtractors/cbtFileExtractor.js';
import { meiliClient } from '../meilisearch.js';
import { generateBookId, generateMangaId } from '../../util/idMaker.js';
import { computeSortKey } from '../bookOrder.js';
import { ShelfFolder } from '../shelves.js';

sharp.concurrency(Math.max(1, Math.floor(os.cpus().length / 2)));
sharp.cache({ memory: 100, files: 200, items: 200 });

type FetchAllResult = {
    manga: ScannedManga;
    metadata: MangaMetadata | null;
}[];

/**
 * Saves the scanned library of one shelf folder to the database.
 * @param scannedLibrary The scanned library object containing manga and books to save.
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
    createOptimisedMangaCovers: boolean = false,
    reporter?: SaveReporter
) {
    const mangas = scannedLibrary.mangas;

    const existingTitles = new Set(
        (
            await db.Mangas.findAll({
                where: { folder_id: folder.id },
                attributes: ['title'],
                raw: true,
            })
        ).map((m: any) => m.title as string)
    );

    // Phase: metadata
    const metaTotal = mangas.filter((m) => !existingTitles.has(m.name)).length;
    let metaDone = 0;

    logger.info(
        `Fetching metadata for ${metaTotal} new manga(s), skipping ${mangas.length - metaTotal} existing.`
    );

    const mangaMetadataResults = await fetchAllMetadata(
        mangas,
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
    for (const { manga } of mangaMetadataResults) totalBooks += manga.books.length;

    let saved = 0;
    await saveMangasAndBooks(
        mangaMetadataResults,
        folder,
        concurrency,
        saveBookCoversSeparately,
        createOptimisedMangaCovers,
        () => {
            saved += 1;
            reporter?.onWriteStep?.(saved, totalBooks);
        }
    );
}

/**
 * Fetches metadata for all new mangas in the scanned library concurrently.
 * @param mangas Array of scanned mangas to fetch metadata for.
 * @param existingTitles Titles of mangas that already exist. These get no metadata.
 * @param concurrency The number of concurrent metadata fetch operations to perform.
 * @returns A promise that resolves to an array of objects containing manga and their metadata.
 */
async function fetchAllMetadata(
    mangas: ScannedManga[],
    existingTitles: Set<string>,
    concurrency: number,
    metadataService: MetadataService,
    onOne?: () => void
): Promise<FetchAllResult> {
    const limit = pLimit(concurrency);
    const promises = mangas.map((manga) =>
        limit(async () => {
            if (existingTitles.has(manga.name)) return { manga, metadata: null };
            const metadata = await metadataService.fetchMetadata(manga.name).catch((e) => {
                logger.warn('metadata fetch failed for %s: %s', manga.name, e?.message || e);
                return null;
            });
            onOne?.();
            return { manga, metadata };
        })
    );
    return Promise.all(promises);
}

/**
 * Saves mangas and their books to the database.
 * @param mangaMetadataResults An array of objects containing manga and their metadata.
 */
async function saveMangasAndBooks(
    results: FetchAllResult,
    folder: ShelfFolder,
    concurrencyLimit: number,
    saveBookCoversSeparately: boolean,
    createOptimisedMangaCovers: boolean,
    onBookSaved?: () => void
) {
    const transaction = await sequelize.transaction();
    const coverLimit = pLimit(concurrencyLimit);
    // Covers are created after the commit, since downloading a cover needs the manga to be visible outside of the transaction.
    const coverTasks: (() => Promise<void>)[] = [];

    try {
        const indexedMangaIds: string[] = [];
        const postCommitTagTasks: { mangaId: string; tags: string[] | undefined | null }[] = [];

        for (const { manga, metadata } of results) {
            const existingManga = await findOrCreateManga(manga, folder.id, metadata, transaction);

            // collect tags to apply after the main transaction commits
            if (metadata?.tags && metadata.tags.length > 0) {
                postCommitTagTasks.push({
                    mangaId: existingManga.getDataValue('id'),
                    tags: metadata.tags,
                });
            }

            if (createOptimisedMangaCovers && (manga.coverPath || metadata?.coverUrl)) {
                coverTasks.push(async () => {
                    try {
                        if (manga.coverPath) {
                            await saveOptimisedMangaCover(
                                existingManga.getDataValue('id'),
                                path.join(folder.path, manga.coverPath)
                            );
                        } else if (metadata?.coverUrl) {
                            await downloadMangaCover(
                                metadata.coverUrl,
                                existingManga.getDataValue('id')
                            );
                        }
                    } catch (err) {
                        logger.error(
                            `Error saving manga cover with id '${existingManga.getDataValue('id')}' and cover path '${manga.coverPath ?? metadata?.coverUrl}':`,
                            err
                        );
                    }
                });
            }

            for (const book of manga.books) {
                const bookId = await saveBookIfNeeded(
                    book,
                    existingManga.getDataValue('id'),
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

            indexedMangaIds.push(existingManga.getDataValue('id'));
        }

        await transaction.commit();

        await Promise.all(coverTasks.map((task) => coverLimit(task)));

        if (postCommitTagTasks.length > 0) {
            const tagConcurrency = Math.max(1, Math.min(concurrencyLimit, 5));
            const tagLimit = pLimit(tagConcurrency);
            const tagTasks = postCommitTagTasks.map(({ mangaId, tags }) =>
                tagLimit(async () => {
                    try {
                        await associateTagsWithManga(mangaId, tags);
                    } catch (err) {
                        logger.warn(
                            `Post-commit tag association failed for ${mangaId}: ${(err as any)?.message || err}`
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
                const indexTasks = indexedMangaIds.map((id) => indexLimit(() => indexManga(id)));
                await Promise.all(indexTasks);
                logger.info(`Indexed ${indexedMangaIds.length} mangas to Meili after scan.`);
            } catch (err) {
                logger.error('Error indexing mangas after scan:', err);
            }
        }
    } catch (error) {
        await transaction.rollback();
        logger.error('Error saving scanned library:', error);
        throw error;
    }
}

/**
 * Save an optimised manga cover in webp format.
 * @param mangaId The ID of the manga.
 * @param coverPath The absolute path to the original cover image.
 * @returns A promise that resolves when the cover has been saved.
 */
async function saveOptimisedMangaCover(mangaId: string, coverPath: string | null) {
    if (!coverPath) return;

    const outPath = await CoverPathService.getMangaCoverPath(mangaId);

    try {
        await fs.promises.access(outPath, fs.constants.F_OK);
        return;
    } catch {
        // not exists
    }

    const readStream = fs.createReadStream(coverPath);

    const transformer = sharp()
        .resize(MANGA_COVER_WIDTH, MANGA_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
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

    if (book.format === 'cbt') {
        const images = await extractImagesFromCbt(path.join(folderPath, book.path));
        if (!images || images.length === 0) return;

        const coverPath = await CoverPathService.getBookCoverPath(bookId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const readStream = fs.createReadStream(images[0].path);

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
 * @param mangaId The ID of the manga to which the book belongs.
 * @param transaction The database transaction to use for the operation.
 * @returns The ID of the saved or existing book.
 */
async function saveBookIfNeeded(
    book: ScannedBook,
    mangaId: string,
    transaction: any
): Promise<string> {
    const existingBook = await db.Books.findOne({
        where: { manga_id: mangaId, file_path: book.path },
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
                manga_id: mangaId,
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
 * Find an existing manga by title in a shelf folder, or create it if it doesn't exist.
 * @param manga The scanned manga object
 * @param folderId The ID of the shelf folder the manga is in.
 * @param metadata The metadata for the manga, if available.
 * @param transaction The database transaction to use for the operation.
 */
async function findOrCreateManga(
    manga: ScannedManga,
    folderId: number,
    metadata: MangaMetadata | null,
    transaction: any
) {
    let existingManga = await db.Mangas.findOne({
        where: { folder_id: folderId, title: manga.name },
        transaction,
    });

    if (!existingManga) {
        existingManga = await db.Mangas.create(
            {
                id: generateMangaId(),
                folder_id: folderId,
                title: manga.name,
                alt_title: metadata?.altTitle || null,
                cover: manga.coverPath,
                author: metadata?.author || null,
                artist: metadata?.artist || null,
                description: metadata?.description || null,
                status: metadata?.status || null,
                content_rating: metadata?.contentRating || null,
                nsfw: isContentRatingNSFW(metadata?.contentRating),
            },
            { transaction }
        );
    }

    return existingManga;
}

/**
 * Save scanned books for a manga. This is intended for use when a specific manga gets rescanned
 * @param mangaId The ID of the manga to which the books belong.
 * @param books The array of scanned books to save.
 * @param folderPath The path of the shelf folder the book paths are relative to.
 * @param reporter Optional reporter for progress updates.
 */
export async function saveMangaBooks(
    mangaId: string,
    books: ScannedBook[],
    folderPath: string,
    concurrencyLimit: number = 5,
    saveBookCoversSeparately: boolean = false,
    reporter?: MangaSaveReporter
) {
    const transaction = await sequelize.transaction();
    const coverTasks: { book: ScannedBook; bookId: string }[] = [];

    try {
        let saved = 0;
        const total = books.length;

        for (const book of books) {
            const bookId = await saveBookIfNeeded(book, mangaId, transaction);
            if (saveBookCoversSeparately) coverTasks.push({ book, bookId });
            saved += 1;
            reporter?.onWriteStep?.(saved, total);
        }

        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        logger.error('Error saving manga books:', error);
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
