import pLimit from 'p-limit';
import { ContentRating } from '../../../common/interfaces/MangaAttributes.js';
import logger from '../../util/logging/logger.js';
import { sequelize } from '../../db/sequelize.js';
import { db } from '../../db/initDatabase.js';
import { indexManga } from '../../services/meiliIndex.js';
import { MangaSaveReporter, SaveReporter } from '../../../common/interfaces/Jobs.js';
import { extractImagesFromCbz } from '../fileExtractors/cbzFileExtractor.js';
import fs from 'fs';
import path from 'path';
import { ScannedChapter, ScannedLibrary, ScannedManga } from '../../../common/interfaces/Scans.js';
import { associateTagsWithManga } from '../../util/tagManagement.js';
import sharp from 'sharp';
import { pipeline } from 'stream/promises';
import os from 'os';
import { isImageName } from '../../util/imageIdentifier.js';
import { MetadataService } from '../MetadataService.js';
import { MangaMetadata } from '../../../common/interfaces/MetadataSevriceAttributes.js';
import {
    CHAPTER_COVER_HEIGHT,
    CHAPTER_COVER_WIDTH,
    MANGA_COVER_HEIGHT,
    MANGA_COVER_WIDTH,
    SHARP_QUALITY,
} from '../../util/optimisedCoverConstants.js';
import { CoverPathService } from '../CoverPathService.js';
import { downloadMangaCover } from '../downloadCover.js';
import { extractImagesFromCbt } from '../fileExtractors/cbtFileExtractor.js';
import { meiliClient } from '../meilisearch.js';
import { generateChapterId, generateMangaId } from '../../util/idMaker.js';
import { ShelfFolder } from '../shelves.js';

sharp.concurrency(Math.max(1, Math.floor(os.cpus().length / 2)));
sharp.cache({ memory: 100, files: 200, items: 200 });

type FetchAllResult = {
    manga: ScannedManga;
    metadata: MangaMetadata | null;
}[];

/**
 * Saves the scanned library of one shelf folder to the database.
 * @param scannedLibrary The scanned library object containing manga and chapters to save.
 * @param folder The shelf folder that was scanned.
 * @param concurrency The number of concurrent operations to perform when fetching metadata.
 * @param reporter An optional reporter object to report progress.
 */

export async function saveScannedLibrary(
    scannedLibrary: ScannedLibrary,
    folder: ShelfFolder,
    metadataService: MetadataService,
    concurrency: number = 5,
    saveChapterCoversSeparately: boolean = false,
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
    let totalChapters = 0;
    for (const { manga } of mangaMetadataResults) totalChapters += manga.chapters.length;

    let saved = 0;
    await saveMangasAndChapters(
        mangaMetadataResults,
        folder,
        concurrency,
        saveChapterCoversSeparately,
        createOptimisedMangaCovers,
        () => {
            saved += 1;
            reporter?.onWriteStep?.(saved, totalChapters);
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
 * Saves mangas and their chapters to the database.
 * @param mangaMetadataResults An array of objects containing manga and their metadata.
 */
async function saveMangasAndChapters(
    results: FetchAllResult,
    folder: ShelfFolder,
    concurrencyLimit: number,
    saveChapterCoversSeparately: boolean,
    createOptimisedMangaCovers: boolean,
    onChapterSaved?: () => void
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

            for (const chapter of manga.chapters) {
                const chapterId = await saveChapterIfNeeded(
                    chapter,
                    existingManga.getDataValue('id'),
                    transaction
                );
                onChapterSaved?.();

                if (chapterId && saveChapterCoversSeparately) {
                    coverTasks.push(async () => {
                        try {
                            await saveChapterCover(chapter, chapterId, folder.path);
                        } catch (err) {
                            logger.error(
                                `Error saving chapter cover for chapter ${chapterId}:`,
                                err
                            );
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
 * Save the cover image of a chapter separately in the same directory as the chapter file.
 * @param chapter The chapter object containing information about the chapter.
 * @param chapterId The ID of the chapter to which the cover image belongs.
 * @param folderPath The path of the shelf folder the chapter path is relative to.
 * @returns A promise that resolves when the cover image has been saved.
 */
async function saveChapterCover(chapter: ScannedChapter, chapterId: string, folderPath: string) {
    if (chapter.coverPath) {
        await linkPrerenderedChapterCover(chapter.coverPath, chapterId);
        return;
    }

    if (chapter.type === 'folder') {
        const images = await fs.promises.readdir(path.join(folderPath, chapter.path));
        const imageFiles = images.filter(isImageName);
        if (imageFiles.length === 0) return;
        imageFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

        const coverPath = await CoverPathService.getChapterCoverPath(chapterId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const readStream = fs.createReadStream(path.join(folderPath, chapter.path, imageFiles[0]));

        const transformer = sharp()
            .resize(CHAPTER_COVER_WIDTH, CHAPTER_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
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

    if (chapter.type === 'cbz') {
        const images = await extractImagesFromCbz(path.join(folderPath, chapter.path));
        if (!images || images.length === 0) return;

        const coverPath = await CoverPathService.getChapterCoverPath(chapterId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const readStream = images[0].stream();

        const transformer = sharp()
            .resize(CHAPTER_COVER_WIDTH, CHAPTER_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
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

    if (chapter.type === 'cbt') {
        const images = await extractImagesFromCbt(path.join(folderPath, chapter.path));
        if (!images || images.length === 0) return;

        const coverPath = await CoverPathService.getChapterCoverPath(chapterId);

        try {
            await fs.promises.access(coverPath, fs.constants.F_OK);
            return;
        } catch {
            // not exists
        }

        const readStream = fs.createReadStream(images[0].path);

        const transformer = sharp()
            .resize(CHAPTER_COVER_WIDTH, CHAPTER_COVER_HEIGHT, { fit: 'cover', position: 'centre' })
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

    throw new Error(`Unsupported chapter type for cover extraction: ${chapter.type}`);
}

/**
 * Links a cover pre-rendered by the Go scanner to the chapter's cover path.
 * Falls back to copying if hard links aren't supported.
 * @param sourcePath The absolute path of the pre-rendered cover.
 * @param chapterId The ID of the chapter to which the cover image belongs.
 */
async function linkPrerenderedChapterCover(sourcePath: string, chapterId: string) {
    const coverPath = await CoverPathService.getChapterCoverPath(chapterId);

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
 * Save a chapter if it doesn't already exist in the database.
 * @param chapter The chapter to save.
 * @param mangaId The ID of the manga to which the chapter belongs.
 * @param transaction The database transaction to use for the operation.
 * @returns The ID of the saved chapter, or null if it already existed.
 */
async function saveChapterIfNeeded(
    chapter: ScannedChapter,
    mangaId: string,
    transaction: any
): Promise<string | null> {
    const existingChapter = await db.Chapters.findOne({
        where: { manga_id: mangaId, file_path: chapter.path },
        transaction,
    });

    if (existingChapter) return existingChapter.getDataValue('id');

    if (isNaN(chapter.chapterNumber)) {
        logger.warn(`Skipping chapter with non-numeric chapter number: ${chapter.name}`);
        return null;
    }

    const title = chapter.standaloneVolume
        ? `Vol. ${chapter.volumeNumber}`
        : chapter.volumeNumber
          ? `Vol. ${chapter.volumeNumber} Ch. ${chapter.chapterNumber}`
          : `Ch. ${chapter.chapterNumber}`;

    return (
        await db.Chapters.create(
            {
                id: generateChapterId(),
                manga_id: mangaId,
                volume_number: chapter.volumeNumber ?? null,
                chapter_number: chapter.chapterNumber,
                title,
                file_path: chapter.path,
                type: chapter.type,
                total_pages: chapter.totalPages,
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
 * Saves chapters to the database for a given manga.
 * @param chapters The array of scanned chapters to save.
 * @param mangaId The ID of the manga to which the chapters belong.
 * @param transaction The database transaction to use for the operation.
 */
async function saveChapters(
    chapters: ScannedChapter[],
    mangaId: string,
    folderPath: string,
    concurrencyLimit: number,
    saveChapterCoversSeparately: boolean,
    transaction: any
) {
    const coverLimit = pLimit(concurrencyLimit);
    const coverTasks: Promise<void>[] = [];

    for (const chapter of chapters) {
        let chapterId: string | null = null;
        const existingChapter = await db.Chapters.findOne({
            where: { manga_id: mangaId, file_path: chapter.path },
            transaction,
        });

        if (existingChapter) chapterId = existingChapter.getDataValue('id');

        if (!existingChapter) {
            if (isNaN(chapter.chapterNumber)) {
                logger.warn(`Skipping chapter with non-numeric chapter number: ${chapter.name}`);
                continue;
            }

            const title = chapter.standaloneVolume
                ? `Vol. ${chapter.volumeNumber}`
                : chapter.volumeNumber
                  ? `Vol. ${chapter.volumeNumber} Ch. ${chapter.chapterNumber}`
                  : `Ch. ${chapter.chapterNumber}`;

            const createdChapter = await db.Chapters.create(
                {
                    id: generateChapterId(),
                    manga_id: mangaId,
                    volume_number: chapter.volumeNumber ?? null,
                    chapter_number: chapter.chapterNumber,
                    title,
                    file_path: chapter.path,
                    type: chapter.type,
                    total_pages: chapter.totalPages,
                },
                { transaction }
            );

            chapterId = createdChapter.getDataValue('id');
        }

        if (chapterId && saveChapterCoversSeparately) {
            coverTasks.push(
                coverLimit(async () => {
                    try {
                        await saveChapterCover(chapter, chapterId, folderPath);
                    } catch (err) {
                        logger.error(`Error saving chapter cover for chapter ${chapterId}:`, err);
                    }
                })
            );
        }
    }
}

/**
 * Save scanned chapters for a manga. Tis is intended for use when a specific manga gets rescanned
 * @param mangaId The ID of the manga to which the chapters belong.
 * @param chapters The array of scanned chapters to save.
 * @param folderPath The path of the shelf folder the chapter paths are relative to.
 * @param reporter Optional reporter for progress updates.
 */
export async function saveMangaChapters(
    mangaId: string,
    chapters: ScannedChapter[],
    folderPath: string,
    concurrencyLimit: number = 5,
    saveChapterCoversSeparately: boolean = false,
    reporter?: MangaSaveReporter
) {
    const transaction = await sequelize.transaction();

    try {
        let saved = 0;
        const total = chapters.length;

        for (const chapter of chapters) {
            await saveChapters(
                [chapter],
                mangaId,
                folderPath,
                concurrencyLimit,
                saveChapterCoversSeparately,
                transaction
            );
            saved += 1;
            reporter?.onWriteStep?.(saved, total);
        }

        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        logger.error('Error saving manga chapters:', error);
        throw error;
    }
}

function isContentRatingNSFW(contentRating?: ContentRating | null): boolean {
    if (!contentRating) return false;
    return contentRating === 'pornographic' || contentRating === 'erotica';
}
