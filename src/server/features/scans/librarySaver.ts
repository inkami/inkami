import pLimit from 'p-limit';
import { ContentRating } from '../../../common/interfaces/MangaAttributes.js';
import logger from '../../util/logging/logger.js';
import { fetchMetadata, MangaMetadata } from '../metadatafetcher/metadataFetcher.js';
import { sequelize } from '../../db/sequelize.js';
import { db } from '../../db/initDatabase.js';
import { MangaSaveReporter, SaveReporter } from '../../../common/interfaces/Jobs.js';
import { extractImagesFromCbz } from '../cbzFileExtractor.js';
import fs from 'fs';
import path from 'path';
import { DATA_PATH } from '../../util/env.js';
import { ScannedChapter, ScannedLibrary, ScannedManga } from '../../../common/interfaces/Scans.js';
import { TagColor } from '../../../common/interfaces/TagAttributes.js';
import tagColors from './tagColors.json' with { type: 'json' };

type FetchAllResult = {
    manga: ScannedManga;
    metadata: MangaMetadata | null;
}[];

/**
 * Saves the scanned library to the database.
 * @param scannedLibrary The scanned library object containing manga and chapters to save.
 * @param concurrency The number of concurrent operations to perform when fetching metadata.
 * @param reporter An optional reporter object to report progress.
 */

export async function saveScannedLibrary(
    scannedLibrary: ScannedLibrary,
    concurrency: number = 5,
    saveChapterCoversSeparately: boolean = false,
    reporter?: SaveReporter
) {
    const mangas = scannedLibrary.mangas;
    // Phase: metadata
    const metaTotal = mangas.length;
    let metaDone = 0;

    const mangaMetadataResults = await fetchAllMetadata(mangas, concurrency, () => {
        metaDone += 1;
        reporter?.onMetadataStep?.(metaDone, metaTotal);
    });

    // Phase: writing
    let totalChapters = 0;
    for (const { manga } of mangaMetadataResults) totalChapters += manga.chapters.length;

    let saved = 0;
    await saveMangasAndChapters(
        mangaMetadataResults,
        concurrency,
        saveChapterCoversSeparately,
        () => {
            saved += 1;
            reporter?.onWriteStep?.(saved, totalChapters);
        }
    );
}

/**
 * Fetches metadata for all mangas in the scanned library concurrently.
 * @param mangas Array of scanned mangas to fetch metadata for.
 * @param concurrency The number of concurrent metadata fetch operations to perform.
 * @returns A promise that resolves to an array of objects containing manga and their metadata.
 */
async function fetchAllMetadata(
    mangas: ScannedManga[],
    concurrency: number,
    onOne?: () => void
): Promise<FetchAllResult> {
    const limit = pLimit(concurrency);
    const promises = mangas.map((manga) =>
        limit(async () => {
            const metadata = await fetchMetadata(manga.name).catch((e) => {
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
    concurrencyLimit: number,
    saveChapterCoversSeparately: boolean,
    onChapterSaved?: () => void
) {
    const transaction = await sequelize.transaction();
    const coverLimit = pLimit(concurrencyLimit);
    const coverTasks: Promise<void>[] = [];

    try {
        for (const { manga, metadata } of results) {
            const existingManga = await findOrCreateManga(manga, metadata, transaction);

            for (const chapter of manga.chapters) {
                const chapterId = await saveChapterIfNeeded(
                    chapter,
                    existingManga.getDataValue('id'),
                    transaction
                );
                onChapterSaved?.();

                if (chapterId && saveChapterCoversSeparately) {
                    coverTasks.push(
                        coverLimit(async () => {
                            try {
                                await saveChapterCover(chapter, chapterId);
                            } catch (err) {
                                logger.error('Error saving chapter cover:', err);
                            }
                        })
                    );
                }
            }
        }

        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        logger.error('Error saving scanned library:', error);
        throw error;
    }
}

/**
 * Save the cover image of a chapter separately in the same directory as the chapter file.
 * @param chapter The chapter object containing information about the chapter.
 * @param chapterId The ID of the chapter to which the cover image belongs.
 * @returns A promise that resolves when the cover image has been saved.
 */
async function saveChapterCover(chapter: ScannedChapter, chapterId: number) {
    if (chapter.type === 'folder') return;

    if (chapter.type === 'cbz') {
        const images = await extractImagesFromCbz(path.join(DATA_PATH, chapter.path));
        if (!images || images.length === 0) return;

        const coverPath = path.join(
            DATA_PATH,
            path.dirname(chapter.path),
            `.cover.chapter.${chapterId}${path.extname(images[0].path)}`
        );

        if (fs.existsSync(coverPath)) return;

        const readStream = images[0].stream();
        const writeStream = fs.createWriteStream(coverPath);

        readStream.pipe(writeStream);
    } else {
        // TODO: handle pdf files
        throw new Error(`Unsupported chapter type for cover extraction: ${chapter.type}`);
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
    mangaId: number,
    transaction: any
): Promise<number | null> {
    const existingChapter = await db.Chapters.findOne({
        where: { file_path: chapter.path },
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
 * Find an existing manga by title, or create it if it doesn't exist.
 * @param manga The scanned manga object
 * @param metadata The metadata for the manga, if available.
 * @param transaction The database transaction to use for the operation.
 */
async function findOrCreateManga(
    manga: ScannedManga,
    metadata: MangaMetadata | null,
    transaction: any
) {
    let existingManga = await db.Mangas.findOne({
        where: { title: manga.name },
        transaction,
    });

    if (!existingManga) {
        existingManga = await db.Mangas.create(
            {
                title: manga.name,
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

    if (metadata?.tags) {
        await associateTagsWithManga(existingManga.getDataValue('id'), metadata.tags, transaction);
    }

    return existingManga;
}

/**
 * Find or create a tag by name and return its ID.
 * @param tagName The name of the tag to find or create.
 * @param transaction The database transaction to use for the operation.
 * @returns The ID of the found or created tag.
 */
async function findOrCreateTag(tagName: string, transaction: any): Promise<number> {
    const tagSlug = createTagSlug(tagName);
    const tagColor = getTagColor(tagSlug);

    const [tag] = await db.Tags.findOrCreate({
        where: { slug: tagSlug },
        defaults: { name: tagName, color: tagColor, slug: tagSlug },
        transaction,
    });
    return tag.getDataValue('id');
}

/**
 * Associate tags with a manga through the MangaTags junction table.
 * @param mangaId The ID of the manga to associate tags with.
 * @param tags Array of tag names to associate with the manga.
 * @param transaction The database transaction to use for the operation.
 */
async function associateTagsWithManga(
    mangaId: number,
    tags: string[],
    transaction: any
): Promise<void> {
    await db.MangaTags.destroy({
        where: { manga_id: mangaId },
        transaction,
    });

    if (!tags || tags.length === 0) {
        return;
    }

    for (const tagName of tags) {
        const tagId = await findOrCreateTag(tagName.trim(), transaction);
        await db.MangaTags.create(
            {
                manga_id: mangaId,
                tag_id: tagId,
            },
            { transaction }
        );
    }
}

/**
 * Create a URL-friendly slug from a tag name.
 * @param tag The tag name to convert to a slug.
 * @returns The generated slug.
 */
function createTagSlug(tag: string): string {
    return tag
        .trim()
        .toLowerCase()
        .normalize('NFKD') // decompose accents (e.g. café → café)
        .replace(/[\u0300-\u036f]/g, '') // strip accents
        .replace(/[^a-z0-9\s-]/g, '') // remove non-alphanumeric except spaces/hyphens
        .replace(/\s+/g, '-') // collapse whitespace into hyphens
        .replace(/-+/g, '-') // collapse multiple hyphens
        .replace(/^-|-$/g, ''); // trim leading & trailing hyphens
}

/**
 * Get the color for a tag based on its slug.
 * @param slug The slug of the tag.
 * @returns The color associated with the tag.
 */
function getTagColor(slug: string): TagColor {
    if (tagColors.red.includes(slug)) return 'red';
    if (tagColors.yellow.includes(slug)) return 'yellow';
    return 'normal';
}

/**
 * Saves chapters to the database for a given manga.
 * @param chapters The array of scanned chapters to save.
 * @param mangaId The ID of the manga to which the chapters belong.
 * @param transaction The database transaction to use for the operation.
 */
async function saveChapters(
    chapters: ScannedChapter[],
    mangaId: number,
    concurrencyLimit: number,
    saveChapterCoversSeparately: boolean,
    transaction: any
) {
    const coverLimit = pLimit(concurrencyLimit);
    const coverTasks: Promise<void>[] = [];

    for (const chapter of chapters) {
        let chapterId: number | null = null;
        const existingChapter = await db.Chapters.findOne({
            where: { file_path: chapter.path },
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
                        await saveChapterCover(chapter, chapterId);
                    } catch (err) {
                        logger.error('Error saving chapter cover:', err);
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
 * @param reporter Optional reporter for progress updates.
 */
export async function saveMangaChapters(
    mangaId: number,
    chapters: ScannedChapter[],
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
