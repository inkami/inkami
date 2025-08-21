import express, { Request, Response } from "express";
import { Chapters, Mangas } from "../db/index.js";
import logger from "../util/logging/logger.js";
import path from "path";
import fs from "fs";
import { dataPath } from "../util/paths.js";
import { extractImagesFromCbz } from "../features/cbzFileExtractor.js";
import { Op } from "sequelize";
import sharp from "sharp";
import archiver from "archiver";
import { authenticate } from "../middleware/authenticateToken.js";
import cache from "../util/cache.js";
import { requireRole } from "../middleware/requireRole.js";
import { ChapterType } from "../../common/interfaces/ChapterAttributes.js";
import { deleteFirstImage } from "../features/deleteFirstImage.js";

const router = express.Router();

router.get(
    "/:chapterId",
    authenticate(),
    async (req: Request, res: Response) => {
        try {
            if (!req.params.chapterId) {
                return res
                    .status(400)
                    .json({ error: "Chapter ID is required" });
            }

            const chapterId = parseInt(req.params.chapterId, 10);
            if (isNaN(chapterId)) {
                return res.status(400).json({ error: "Invalid chapter ID" });
            }

            const cacheKey = `chapter:${chapterId}`;
            if (cache.has(cacheKey)) return res.json(cache.get(cacheKey));

            const chapter = await Chapters.findByPk(chapterId);
            if (!chapter) {
                return res.status(404).json({ error: "Chapter not found" });
            }

            cache.set(cacheKey, chapter);
            res.json(chapter);
        } catch (error) {
            logger.error("Error fetching chapter:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

router.get(
    "/:chapterId/download",
    authenticate(),
    async (req: Request, res: Response) => {
        try {
            if (!req.params.chapterId) {
                return res
                    .status(400)
                    .json({ error: "Chapter ID is required" });
            }

            const chapterId = parseInt(req.params.chapterId, 10);
            if (isNaN(chapterId)) {
                return res.status(400).json({ error: "Invalid chapter ID" });
            }

            const chapter = await Chapters.findByPk(chapterId);
            if (!chapter) {
                return res.status(404).json({ error: "Chapter not found" });
            }

            const chapterName =
                chapter.getDataValue("title") ||
                `Chapter ${chapter.getDataValue("chapter_number")}`;
            const chapterPath = path.join(
                dataPath,
                chapter.getDataValue("file_path")
            );

            if (!fs.existsSync(chapterPath)) {
                return res
                    .status(404)
                    .json({ error: "Chapter file not found" });
            }

            if (chapter.getDataValue("type") === "folder") {
                res.setHeader(
                    "Content-Disposition",
                    `attachment; filename="${chapterName} - ${chapterId}.cbz"`
                );
                res.setHeader("Content-Type", "application/zip");

                const archive = archiver("zip", { zlib: { level: 9 } });

                archive.on("error", (err) => {
                    logger.error("Archiver error:", err);
                    res.end();
                });

                archive.pipe(res);
                archive.directory(chapterPath, false);
                archive.finalize();
            } else {
                const fileEnding = chapter
                    .getDataValue("file_path")
                    .split(".")
                    .pop();

                // Simply download the chapter file if it's not a folder
                res.download(
                    chapterPath,
                    `${chapterName} - ${chapterId}.${fileEnding}`,
                    (err) => {
                        if (err) {
                            logger.error("Error downloading chapter:", err);
                            res.status(500).json({
                                error: "Internal Server Error",
                            });
                        }
                    }
                );
            }
        } catch (error) {
            logger.error("Error fetching chapter for download:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

router.get(
    "/:chapterId/readerdata",
    authenticate(),
    async (req: Request, res: Response) => {
        try {
            const chapterId = parseInt(req.params.chapterId, 10);
            if (isNaN(chapterId)) {
                return res.status(400).json({ error: "Invalid chapter ID" });
            }

            const chapter = await Chapters.findByPk(chapterId, {
                include: [{ model: Mangas }],
            });

            if (!chapter) {
                return res.status(404).json({ error: "Chapter not found" });
            }

            const nextChapter = await Chapters.findOne({
                where: {
                    manga_id: chapter.getDataValue("manga_id"),
                    chapter_number: {
                        [Op.gt]: chapter.getDataValue("chapter_number"),
                    },
                },
                order: [["chapter_number", "ASC"]],
            });

            const manga = chapter.get("Manga");
            const chapterData = chapter.toJSON();
            delete chapterData.Manga;

            res.json({
                chapter: chapterData,
                manga,
                nextChapterId: nextChapter
                    ? nextChapter.getDataValue("id")
                    : null,
            });
        } catch (error) {
            logger.error("Error fetching chapter reader data:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

router.delete(
    "/:chapterId/firstpage",
    authenticate(),
    requireRole("admin"),
    async (req: Request, res: Response) => {
        try {
            const chapterId = parseInt(req.params.chapterId, 10);
            if (isNaN(chapterId)) {
                return res.status(400).json({ error: "Invalid chapter ID" });
            }

            const chapter = await Chapters.findByPk(chapterId);
            if (!chapter) {
                return res.status(404).json({ error: "Chapter not found" });
            }

            const chapterPath = path.join(
                dataPath,
                chapter.getDataValue("file_path")
            );

            if (!fs.existsSync(chapterPath)) {
                return res
                    .status(404)
                    .json({ error: "Chapter file not found" });
            }

            const chapterType: ChapterType = chapter.getDataValue("type");

            await deleteFirstImage(
                chapterId.toString(),
                chapterPath,
                chapterType
            );

            res.json({ message: "First page deleted successfully" });
        } catch (error) {
            if (
                error instanceof Error &&
                error.message.includes("No image files found")
            ) {
                return res
                    .status(404)
                    .json({ error: "No images found in chapter" });
            }
            logger.error("Error deleting first page of chapter:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

router.get(
    "/:chapterId/images/:pageIndex",
    authenticate(true),
    async (req: Request, res: Response) => {
        try {
            const chapterId = req.params.chapterId;
            const pageIndex = parseInt(req.params.pageIndex, 10);
            const format = (req.query.format as string)?.toLowerCase() || null;

            const chapter = await Chapters.findByPk(chapterId, {
                attributes: ["id", "file_path", "type"],
            });
            if (!chapter) {
                return res.status(404).json({ error: "Chapter not found" });
            }

            const chapterPath: string = path.join(
                dataPath,
                chapter.getDataValue("file_path")
            );
            const type: "cbz" | "cbr" | "folder" = chapter.getDataValue("type");

            if (!fs.existsSync(chapterPath)) {
                return res
                    .status(404)
                    .json({ error: "Chapter file not found" });
            }

            switch (type) {
                case "cbz":
                    await serveCbzImage(chapterPath, pageIndex, format, res);
                    break;

                case "cbr":
                    throw new Error("CBR support is not implemented yet");

                case "folder":
                    await serveFolderImage(chapterPath, pageIndex, format, res);
                    break;

                default:
                    return res
                        .status(400)
                        .json({ error: "Unsupported chapter type" });
            }
        } catch (error) {
            logger.error("Error fetching chapter images:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    }
);

async function serveCbzImage(
    cbzPath: string,
    pageIndex: number,
    format: string | null,
    res: express.Response
) {
    const images = await extractImagesFromCbz(cbzPath);

    if (!images?.length) {
        return res.status(404).json({ error: "No valid images found" });
    }

    images.sort((a, b) =>
        a.path.localeCompare(b.path, undefined, { numeric: true })
    );

    if (pageIndex < 0 || pageIndex >= images.length) {
        return res.status(404).json({ error: "Page not found" });
    }

    const targetFile = images[pageIndex];

    if (format === "jpeg") {
        res.setHeader("Content-Type", "image/jpeg");
        targetFile.stream().pipe(sharp().jpeg()).pipe(res);
    } else {
        res.setHeader("Content-Type", guessMimeType(targetFile.path));
        targetFile.stream().pipe(res);
    }
}

async function serveFolderImage(
    folderPath: string,
    pageIndex: number,
    format: string | null,
    res: express.Response
) {
    const files = (await fs.promises.readdir(folderPath))
        .filter((name) => /\.(jpg|jpeg|png|webp)$/i.test(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (pageIndex < 0 || pageIndex >= files.length) {
        return res.status(404).json({ error: "Page not found" });
    }

    const imagePath = path.join(folderPath, files[pageIndex]);

    if (format === "jpeg") {
        res.setHeader("Content-Type", "image/jpeg");
        fs.createReadStream(imagePath).pipe(sharp().jpeg()).pipe(res);
    } else {
        res.setHeader("Content-Type", guessMimeType(imagePath));
        fs.createReadStream(imagePath).pipe(res);
    }
}

/**
 * Guesses the MIME type based on the file extension.
 * @param fileName The name of the file to guess the MIME type for.
 * @returns The guessed MIME type.
 */
function guessMimeType(fileName: string): string {
    const ext = path.extname(fileName).toLowerCase();
    switch (ext) {
        case ".jpg":
        case ".jpeg":
            return "image/jpeg";
        case ".png":
            return "image/png";
        case ".webp":
            return "image/webp";
        default:
            return "application/octet-stream";
    }
}

export default router;
