import express, { Request, Response } from "express";
import { body, validationResult } from "express-validator";
import { ReadingStates } from "../db/index.js";
import logger from "../util/logging/logger.js";
import { authenticateToken } from "../middleware/authenticateToken.js";

const readingRouter = express.Router();

readingRouter.use(authenticateToken);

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

            console.log(userId);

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

readingRouter.put("/chapterProgress", (req, res) => {
    res.json({ message: "Reading states fetched successfully" });
});

export default readingRouter;
