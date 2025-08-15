import express from "express";
import { Chapters, Mangas } from "../db/index.js";
import logger from "../util/logging/logger.js";
import path from "path";
import fs from "fs";
import { dataPath } from "../util/paths.js";
import { extractImagesFromCbz } from "../features/cbzFileExtractor.js";
import { Op } from "sequelize";

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        const chapters = await Chapters.findAll();
        res.json(chapters);
    } catch (error) {
        logger.error("Error fetching chapters:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

router.get("/:chapterId", async (req, res) => {
    try {
        const chapterId = req.params.chapterId;
        const chapter = await Chapters.findByPk(chapterId);
        if (!chapter) {
            return res.status(404).json({ error: "Chapter not found" });
        }
        res.json(chapter);
    } catch (error) {
        logger.error("Error fetching chapter:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

router.get("/:chapterId/readerdata", async (req, res) => {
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
            nextChapterId: nextChapter ? nextChapter.getDataValue("id") : null,
        });
    } catch (error) {
        logger.error("Error fetching chapter reader data:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

router.get("/:chapterId/images/:pageIndex", async (req, res) => {
    try {
        const chapterId = req.params.chapterId;
        const pageIndex = parseInt(req.params.pageIndex, 10);

        const chapter = await Chapters.findByPk(chapterId);
        if (!chapter) {
            return res.status(404).json({ error: "Chapter not found" });
        }

        const chapterPath: string = path.join(
            dataPath,
            chapter.getDataValue("file_path")
        );
        const type: "cbz" | "cbr" | "folder" = chapter.getDataValue("type");

        if (!fs.existsSync(chapterPath)) {
            return res.status(404).json({ error: "Chapter file not found" });
        }

        switch (type) {
            case "cbz":
                await serveCbzImage(chapterPath, pageIndex, res);
                break;

            case "cbr":
                // await serveCbrImage(chapterPath, pageIndex, res);
                throw new Error("CBR support is not implemented yet");
                break;

            case "folder":
                await serveFolderImage(chapterPath, pageIndex, res);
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
});

/**
 * Serves an image from a CBZ file based on the page index.
 * @param cbzPath The path to the CBZ file.
 * @param pageIndex The index of the image to serve.
 * @param res The Express response object.
 * @returns A response with the image or a 404 error if not found.
 */
async function serveCbzImage(
    cbzPath: string,
    pageIndex: number,
    res: express.Response
) {
    const images = await extractImagesFromCbz(cbzPath);

    if (images === null) {
        return res.status(404).json({ error: "No valid images found" });
    }

    images.sort((a, b) =>
        a.path.localeCompare(b.path, undefined, { numeric: true })
    );

    if (pageIndex < 0 || pageIndex >= images.length) {
        return res.status(404).json({ error: "Page not found" });
    }

    const targetFile = images[pageIndex];
    res.setHeader("Content-Type", guessMimeType(targetFile.path));
    targetFile.stream().pipe(res);
}

/**
 * Serves an image from a folder based on the page index.
 * @param folderPath The path to the folder containing images.
 * @param pageIndex The index of the image to serve.
 * @param res The Express response object.
 * @returns A response with the image or a 404 error if not found.
 */
async function serveFolderImage(
    folderPath: string,
    pageIndex: number,
    res: express.Response
) {
    const files = (await fs.promises.readdir(folderPath))
        .filter((name) => /\.(jpg|jpeg|png|webp)$/i.test(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (pageIndex < 0 || pageIndex >= files.length) {
        return res.status(404).json({ error: "Page not found" });
    }

    const imagePath = path.join(folderPath, files[pageIndex]);
    res.setHeader("Content-Type", guessMimeType(imagePath));
    fs.createReadStream(imagePath).pipe(res);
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
