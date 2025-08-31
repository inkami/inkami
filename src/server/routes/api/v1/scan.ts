import express from 'express';
import { scanLibrary, scanManga } from '../../../features/libraryScanner.js';
import { dataPath } from '../../../util/paths.js';
import { saveMangaChapters, saveScannedLibrary } from '../../../features/librarySaver.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import cache from '../../../util/cache.js';
import path from 'path';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../features/activities.js';

const router = express.Router();

router.use(authenticate());
router.use(requireRole('admin'));

/**
 * @openapi
 * /scans/fullscan:
 *   get:
 *     summary: Start a full scan of the library
 *     description: This endpoint initiates a full scan of the library, which scans all manga and their chapters, fetches metadata for those mangas and updates the database accordingly. This does not override existing data. Requests to this endpoint will take some time to complete, depending on the size of the library.
 *     tags: [Scan]
 *     responses:
 *       200:
 *         description: Full scan started successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ScanResult'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/fullscan', async (req, res) => {
    try {
        const concurrencyLimit = 5;

        logger.info('Starting scan of the library...');

        createActivity({
            level: 'info',
            name: `Full scan started`,
            type: 'FullScanStarted',
            userId: (req as any).user.id,
        });

        const start = new Date();
        const scannedLibrary = await scanLibrary(dataPath, concurrencyLimit);
        await saveScannedLibrary(scannedLibrary, concurrencyLimit);
        const timeElapsed = new Date().getTime() - start.getTime();

        const foundChapters = scannedLibrary.mangas.reduce(
            (acc, manga) => acc + manga.chapters.length,
            0
        );

        logger.info(
            `Initial scan completed. Found ${scannedLibrary.mangas.length} mangas and ${foundChapters} chapters in ${timeElapsed}ms.`
        );

        cache.del('mangas_list');

        createActivity({
            level: 'info',
            name: `Full scan completed`,
            type: 'FullScanCompleted',
            userId: (req as any).user.id,
        });

        res.json({
            success: true,
            foundMangas: scannedLibrary.mangas.length,
            foundChapters: foundChapters,
            timeElapsed: `${timeElapsed}ms`,
        });
    } catch (error) {
        logger.error('Error during initial scan:', error);
        res.status(500).json({ error: 'Failed to perform initial scan.' });
    }
});

/**
 * @openapi
 * /scans/dryrun:
 *   get:
 *     summary: Start a dry run scan of the library
 *     description: This endpoint initiates a dry run scan of the library, which simulates the scanning process without making any changes to the database. Requests to this endpoint may take some time to complete, depending on the size of the library.
 *     tags: [Scan]
 *     responses:
 *       200:
 *         description: Dry run scan started successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DryRunScanResult'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/dryrun', async (req, res) => {
    try {
        const plimit = req.query.concurrency ? parseInt(req.query.concurrency as string, 10) : 5;

        logger.info(`Starting dry run scan of the library with concurrency limit: ${plimit}`);

        const start = new Date();
        const scannedLibrary = await scanLibrary(dataPath, plimit);
        const timeElapsed = new Date().getTime() - start.getTime();

        const foundChapters = scannedLibrary.mangas.reduce(
            (acc, manga) => acc + manga.chapters.length,
            0
        );

        logger.info(
            `Dry run scan completed. Found ${scannedLibrary.mangas.length} mangas and ${foundChapters} chapters in ${timeElapsed}ms.`
        );

        res.json({
            success: true,
            foundMangas: scannedLibrary.mangas.length,
            foundChapters: foundChapters,
            timeElapsed: `${timeElapsed}ms`,
            mangas: scannedLibrary.mangas,
        });
    } catch (error) {
        logger.error('Error during dry run scan:', error);
        res.status(500).json({ error: 'Failed to perform dry run scan.' });
    }
});

/**
 * @openapi
 * /scans/mangas/{mangaid}:
 *   get:
 *     summary: Scan a specific manga
 *     description: This endpoint initiates a scan for a specific manga by its ID, fetching its chapters and updating the database accordingly.
 *     tags: [Scan]
 *     parameters:
 *       - in: path
 *         name: mangaid
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Manga scanned successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MangaScanResult'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         description: Manga not found
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/mangas/:mangaid', async (req, res) => {
    try {
        const concurrencyLimit = 5;

        const mangaid = req.params.mangaid;
        const manga = await db.Mangas.findOne({
            where: { id: mangaid },
        });

        if (!manga) {
            return res.status(404).json({ error: 'Manga not found.' });
        }

        logger.info(`Starting scan of manga: ${req.params.mangaid}`);

        const start = new Date();
        const scanResult = await scanManga(
            path.join(dataPath, manga.getDataValue('title')),
            manga.getDataValue('title'),
            dataPath,
            concurrencyLimit
        );

        if (!scanResult) {
            return res.status(404).json({ error: 'No chapters found.' });
        }

        await saveMangaChapters(manga.getDataValue('id'), scanResult.chapters);

        const timeElapsed = new Date().getTime() - start.getTime();
        logger.info(`Scan of manga ${req.params.mangaid} completed in ${timeElapsed}ms.`);

        cache.del('manga:' + mangaid);

        res.json({
            success: true,
            foundChapters: scanResult.chapters.length,
            timeElapsed: `${timeElapsed}ms`,
            manga: scanResult,
        });
    } catch (error) {
        logger.error('Error while scanning manga:', error);
        res.status(500).json({ error: 'Failed to scan manga.' });
    }
});

export default router;
