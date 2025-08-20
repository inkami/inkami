import express, { Request, Response } from "express";
import { body, validationResult } from "express-validator";
import { ChapterProgress, ReadingStates, sequelize } from "../db/index.js";
import logger from "../util/logging/logger.js";
import { authenticate } from "../middleware/authenticateToken.js";
import { QueryTypes } from "sequelize";

const readingRouter = express.Router();

readingRouter.use(authenticate());

readingRouter.get(
    "/readingState/:mangaId",
    async (req: Request, res: Response) => {
        try {
            const mangaId = parseInt(req.params.mangaId, 10);
            if (isNaN(mangaId)) {
                return res.status(400).json({
                    error: "Invalid manga ID",
                });
            }

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: "User not authenticated",
                });
            }

            const readingState = await ReadingStates.findOne({
                where: {
                    manga_id: mangaId,
                    user_id: userId,
                },
            });

            if (!readingState) {
                return res.status(404).json({
                    error: "Reading state not found",
                });
            }

            return res.json(readingState.toJSON());
        } catch (error) {
            logger.error("Error fetching reading state:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

readingRouter.delete(
    "/readingState/:mangaId",
    async (req: Request, res: Response) => {
        try {
            const mangaId = parseInt(req.params.mangaId, 10);
            if (isNaN(mangaId)) {
                return res.status(400).json({
                    error: "Invalid manga ID",
                });
            }

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: "User not authenticated",
                });
            }

            const deletedCount = await ReadingStates.destroy({
                where: {
                    manga_id: mangaId,
                    user_id: userId,
                },
            });

            if (deletedCount === 0) {
                return res.status(404).json({
                    error: "Reading state not found",
                });
            }

            return res.json({
                message: "Reading state deleted successfully",
            });
        } catch (error) {
            logger.error("Error deleting reading state:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

readingRouter.put(
    "/readingState",
    [
        body("mangaId").isInt().withMessage("Manga ID must be an integer"),
        body("lastReadChapterId")
            .isInt()
            .withMessage("Last read chapter ID must be an integer if provided"),
    ],
    async (req: Request, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: "error",
                    message: errors.array(),
                });
            }

            const { mangaId, lastReadChapterId } = req.body;

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: "User not authenticated",
                });
            }

            await ReadingStates.upsert({
                manga_id: mangaId,
                user_id: userId,
                last_read_chapter_id: lastReadChapterId || null,
            });

            return res.json({
                message: "Reading state saved successfully",
                data: { mangaId, userId, lastReadChapterId },
            });
        } catch (error) {
            logger.error("Error saving reading state:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

readingRouter.get(
    "/chapterProgress/:chapterId",
    async (req: Request, res: Response) => {
        try {
            const chapterId = parseInt(req.params.chapterId, 10);
            if (isNaN(chapterId)) {
                return res.status(400).json({
                    error: "Invalid chapter ID",
                });
            }

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: "User not authenticated",
                });
            }

            const chapterProgress = await ChapterProgress.findOne({
                where: {
                    chapter_id: chapterId,
                    user_id: userId,
                },
            });

            if (!chapterProgress) {
                return res.status(404).json({
                    error: "Chapter progress not found",
                });
            }

            return res.json(chapterProgress.toJSON());
        } catch (error) {
            logger.error("Error fetching chapter progress:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

readingRouter.put(
    "/chapterProgress",
    [
        body("chapterId").isInt().withMessage("Chapter ID must be an integer"),
        body("currentPage")
            .isInt()
            .withMessage("Current page must be an integer"),
    ],
    async (req: Request, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: "error",
                    message: errors.array(),
                });
            }

            const { chapterId, currentPage } = req.body;

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: "User not authenticated",
                });
            }

            await ChapterProgress.upsert({
                chapter_id: chapterId,
                user_id: userId,
                current_page: currentPage,
            });

            return res.json({
                message: "Chapter progress saved successfully",
                data: { chapterId, userId, currentPage },
            });
        } catch (error) {
            logger.error("Error saving chapter progress:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

async function getContinueReading(userId: number) {
    const [rows] = await sequelize.query(
        `SELECT 
    Chapters.id AS chapter_id,
    Chapters.total_pages AS total_pages,
    Chapters.title AS chapter_title,
    Chapters.chapter_number AS chapter_number,
    COALESCE(ChapterProgress.current_page, 0) AS current_page
FROM ReadingStates
LEFT JOIN ChapterProgress
    ON ReadingStates.last_read_chapter_id = ChapterProgress.chapter_id
   AND ReadingStates.user_id = ChapterProgress.user_id
JOIN Chapters
    ON ReadingStates.last_read_chapter_id = Chapters.id
WHERE ReadingStates.user_id = :userId
ORDER BY ReadingStates.updated_at DESC
LIMIT 6;`,
        {
            replacements: { userId },
            type: QueryTypes.RAW,
        }
    );

    return rows as {
        chapter_id: number;
        total_pages: number;
        chapter_title: string;
        chapter_number: number;
        current_page: number;
    }[];
}

readingRouter.get("/continueReading", async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user.id;

        if (
            userId === undefined ||
            userId === null ||
            typeof userId !== "number"
        ) {
            return res.status(401).json({
                error: "User not authenticated",
            });
        }

        const continueData = await getContinueReading(userId);

        if (continueData.length === 0) {
            return res.status(404).json({
                message: "No recent reading progress found",
            });
        }

        return res.json(continueData);
    } catch (error) {
        logger.error("Error fetching continue reading:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

export default readingRouter;
