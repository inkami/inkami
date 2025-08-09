import express from "express";
import { scanLibrary } from "../features/libraryScanner.js";
import path from "path";
import { rootPath } from "../util/paths.js";
import { saveScannedLibrary } from "../features/librarySaver.js";
import logger from "../util/logging/logger.js";

const router = express.Router();

router.get("/initscan", async (req, res) => {
    try {
        const scannedLibrary = await scanLibrary(path.join(rootPath, "data"));
        await saveScannedLibrary(scannedLibrary);
        res.json({
            success: true,
            foundMangas: scannedLibrary.mangas.length,
            foundChapters: scannedLibrary.mangas.reduce(
                (acc, manga) => acc + manga.chapters.length,
                0
            ),
        });
    } catch (error) {
        logger.error("Error during initial scan:", error);
        res.status(500).json({ error: "Failed to perform initial scan." });
    }
});

router.get("/dryrun", async (req, res) => {
    try {
        const scannedLibrary = await scanLibrary(path.join(rootPath, "data"));
        res.json({
            success: true,
            foundMangas: scannedLibrary.mangas.length,
            foundChapters: scannedLibrary.mangas.reduce(
                (acc, manga) => acc + manga.chapters.length,
                0
            ),
            mangas: scannedLibrary.mangas,
        });
    } catch (error) {
        logger.error("Error during dry run scan:", error);
        res.status(500).json({ error: "Failed to perform dry run scan." });
    }
});

export default router;
