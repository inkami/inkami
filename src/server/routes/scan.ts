import express from "express";
import { scanLibrary } from "../features/libraryScanner.js";
import { dataPath } from "../util/paths.js";
import { saveScannedLibrary } from "../features/librarySaver.js";
import logger from "../util/logging/logger.js";
import { authenticate } from "../middleware/authenticateToken.js";
import { requireRole } from "../middleware/requireRole.js";
import cache from "../util/cache.js";

const router = express.Router();

router.use(authenticate());
router.use(requireRole("admin"));

router.get("/initscan", async (req, res) => {
    try {
        const concurrencyLimit = 5;

        const start = new Date();
        const scannedLibrary = await scanLibrary(dataPath, concurrencyLimit);
        await saveScannedLibrary(scannedLibrary, concurrencyLimit);
        const timeElapsed = new Date().getTime() - start.getTime();

        cache.del("mangas_list");

        res.json({
            success: true,
            foundMangas: scannedLibrary.mangas.length,
            foundChapters: scannedLibrary.mangas.reduce(
                (acc, manga) => acc + manga.chapters.length,
                0
            ),
            timeElapsed: `${timeElapsed}ms`,
        });
    } catch (error) {
        logger.error("Error during initial scan:", error);
        res.status(500).json({ error: "Failed to perform initial scan." });
    }
});

router.get("/dryrun", async (req, res) => {
    try {
        const plimit = req.query.concurrency
            ? parseInt(req.query.concurrency as string, 10)
            : 5;

        const start = new Date();
        const scannedLibrary = await scanLibrary(dataPath, plimit);
        const timeElapsed = new Date().getTime() - start.getTime();
        res.json({
            success: true,
            foundMangas: scannedLibrary.mangas.length,
            foundChapters: scannedLibrary.mangas.reduce(
                (acc, manga) => acc + manga.chapters.length,
                0
            ),
            timeElapsed: `${timeElapsed}ms`,
            mangas: scannedLibrary.mangas,
        });
    } catch (error) {
        logger.error("Error during dry run scan:", error);
        res.status(500).json({ error: "Failed to perform dry run scan." });
    }
});

export default router;
