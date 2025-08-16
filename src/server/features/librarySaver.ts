import pLimit from "p-limit";
import { ContentRating } from "../../common/interfaces/MangaAttributes.js";
import { sequelize, Mangas, Chapters } from "../db/index.js";
import logger from "../util/logging/logger.js";
import { ScannedLibrary, ScannedManga } from "./libraryScanner.js";
import { fetchMetadata } from "./metadataFetcher.js";

/**
 * Saves the scanned library to the database.
 * @param scannedLibrary The scanned library object containing manga and chapters to save.
 * @param concurrency The number of concurrent operations to perform when fetching metadata.
 */
export async function saveScannedLibrary(
    scannedLibrary: ScannedLibrary,
    concurrency: number = 5
) {
    const mangaMetadataResults = await fetchAllMetadata(
        scannedLibrary.mangas,
        concurrency
    );

    await saveMangasAndChapters(mangaMetadataResults);
}

async function fetchAllMetadata(mangas: ScannedManga[], concurrency: number) {
    const limit = pLimit(concurrency);

    const promises = mangas.map((manga) =>
        limit(async () => {
            const metadata = await fetchMetadata(manga.name);
            return { manga, metadata };
        })
    );

    return Promise.all(promises);
}

async function saveMangasAndChapters(
    mangaMetadataResults: { manga: any; metadata: any }[]
) {
    const transaction = await sequelize.transaction();

    try {
        for (const { manga, metadata } of mangaMetadataResults) {
            const existingManga = await findOrCreateManga(
                manga,
                metadata,
                transaction
            );
            await saveChapters(
                manga.chapters,
                existingManga.getDataValue("id"),
                transaction
            );
        }

        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        logger.error("Error saving scanned library:", error);
        throw error;
    }
}

/**
 * Find an existing manga by title, or create it if it doesn't exist.
 */
async function findOrCreateManga(manga: any, metadata: any, transaction: any) {
    let existingManga = await Mangas.findOne({
        where: { title: manga.name },
        transaction,
    });

    if (!existingManga) {
        existingManga = await Mangas.create(
            {
                title: manga.name,
                cover: manga.coverPath,
                author: metadata?.author || null,
                artist: metadata?.artist || null,
                description: metadata?.description || null,
                tags: metadata?.tags?.join(",") || null,
                status: metadata?.status || null,
                content_rating: metadata?.contentRating || null,
                nsfw: isContentRatingNSFW(metadata?.contentRating),
            },
            { transaction }
        );
    }

    return existingManga;
}

async function saveChapters(
    chapters: any[],
    mangaId: number,
    transaction: any
) {
    for (const chapter of chapters) {
        const existingChapter = await Chapters.findOne({
            where: { file_path: chapter.path },
            transaction,
        });

        if (!existingChapter) {
            if (isNaN(chapter.chapterNumber)) {
                logger.warn(
                    `Skipping chapter with non-numeric chapter number: ${chapter.name}`
                );
                continue;
            }

            const title = chapter.volumeNumber
                ? `Vol. ${chapter.volumeNumber} Ch. ${chapter.chapterNumber}`
                : `Ch. ${chapter.chapterNumber}`;

            await Chapters.create(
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

function isContentRatingNSFW(contentRating?: ContentRating | null): boolean {
    if (!contentRating) return false;
    return contentRating === "pornographic" || contentRating === "erotica";
}
