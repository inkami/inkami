import pLimit from 'p-limit';
import { ContentRating } from '../../../common/interfaces/MangaAttributes.js';
import logger from '../../util/logging/logger.js';
import { ScannedChapter, ScannedLibrary, ScannedManga } from './libraryScanner.js';
import { fetchMetadata, MangaMetadata } from '../metadataFetcher.js';
import { sequelize } from '../../db/sequelize.js';
import { db } from '../../db/initDatabase.js';
import { MangaSaveReporter, SaveReporter } from '../../../common/interfaces/Jobs.js';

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
    await saveMangasAndChapters(mangaMetadataResults, () => {
        saved += 1;
        reporter?.onWriteStep?.(saved, totalChapters);
    });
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
async function saveMangasAndChapters(results: FetchAllResult, onChapterSaved?: () => void) {
    const transaction = await sequelize.transaction();
    try {
        for (const { manga, metadata } of results) {
            const existingManga = await findOrCreateManga(manga, metadata, transaction);
            for (const chapter of manga.chapters) {
                await saveChapterIfNeeded(chapter, existingManga.getDataValue('id'), transaction);
                onChapterSaved?.();
            }
        }
        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        logger.error('Error saving scanned library:', error);
        throw error;
    }
}

async function saveChapterIfNeeded(chapter: ScannedChapter, mangaId: number, transaction: any) {
    const existingChapter = await db.Chapters.findOne({
        where: { file_path: chapter.path },
        transaction,
    });

    if (existingChapter) return;

    if (isNaN(chapter.chapterNumber)) {
        logger.warn(`Skipping chapter with non-numeric chapter number: ${chapter.name}`);
        return;
    }

    const title = chapter.volumeNumber
        ? `Vol. ${chapter.volumeNumber} Ch. ${chapter.chapterNumber}`
        : `Ch. ${chapter.chapterNumber}`;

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
        { transaction }
    );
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
                tags: metadata?.tags?.join(',') || null,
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
async function saveChapters(chapters: ScannedChapter[], mangaId: number, transaction: any) {
    for (const chapter of chapters) {
        const existingChapter = await db.Chapters.findOne({
            where: { file_path: chapter.path },
            transaction,
        });

        if (!existingChapter) {
            if (isNaN(chapter.chapterNumber)) {
                logger.warn(`Skipping chapter with non-numeric chapter number: ${chapter.name}`);
                continue;
            }

            const title = chapter.volumeNumber
                ? `Vol. ${chapter.volumeNumber} Ch. ${chapter.chapterNumber}`
                : `Ch. ${chapter.chapterNumber}`;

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
                { transaction }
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
    reporter?: MangaSaveReporter
) {
    const transaction = await sequelize.transaction();

    try {
        let saved = 0;
        const total = chapters.length;

        for (const chapter of chapters) {
            await saveChapters([chapter], mangaId, transaction);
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
