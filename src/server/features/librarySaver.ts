import { ContentRating } from "../../common/interfaces/MangaAttributes.js";
import { sequelize, Mangas, Chapters } from "../db/index.js";
import logger from "../util/logging/logger.js";
import { ScannedLibrary } from "./libraryScanner.js";
import { fetchMetadata } from "./metadataFetcher.js";

/**
 * Saves the scanned library to the database.
 * @param scannedLibrary The scanned library object containing manga and chapters to save.
 */
export async function saveScannedLibrary(scannedLibrary: ScannedLibrary) {
    const transaction = await sequelize.transaction();

    try {
        for (const manga of scannedLibrary.mangas) {
            let existingManga = await Mangas.findOne({
                where: { title: manga.name },
                transaction,
            });

            if (!existingManga) {
                const metadata = await fetchMetadata(manga.name);
                console.log(metadata?.mangadexId);
                existingManga = await Mangas.create(
                    {
                        title: manga.name,
                        cover: manga.coverPath,
                        author: metadata?.author || null,
                        artist: metadata?.artist || null,
                        description: metadata?.description || null,
                        tags: metadata?.tags.join(",") || null,
                        status: metadata?.status || null,
                        content_rating: metadata?.contentRating || null,
                        nsfw: isContentRatingNSFW(metadata?.contentRating),
                    },
                    { transaction }
                );
            }

            const mangaId = existingManga.getDataValue("id");

            for (const chapter of manga.chapters) {
                const existingChapter = await Chapters.findOne({
                    where: { file_path: chapter.path },
                    transaction,
                });

                if (!existingChapter) {
                    const title = chapter.volumeNumber
                        ? `Vol. ${chapter.volumeNumber} Ch. ${chapter.chapterNumber}`
                        : `Ch. ${chapter.chapterNumber}`;

                    if (isNaN(chapter.chapterNumber)) {
                        logger.warn(
                            `Skipping chapter with non-numeric chapter number: ${chapter.name}`
                        );
                        continue;
                    }

                    await Chapters.create(
                        {
                            manga_id: mangaId,
                            volume_number: chapter.volumeNumber ?? null,
                            chapter_number: chapter.chapterNumber,
                            title: title,
                            file_path: chapter.path,
                            type: chapter.type,
                            total_pages: chapter.totalPages,
                        },
                        { transaction }
                    );
                }
            }
        }

        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        logger.error("Error saving scanned library:", error);
        throw error;
    }
}

function isContentRatingNSFW(contentRating?: ContentRating | null): boolean {
    if (!contentRating) return false;
    return contentRating === "pornographic" || contentRating === "erotica";
}
