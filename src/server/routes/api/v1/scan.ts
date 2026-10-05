import express from 'express';
import { scanLibrary, scanManga } from '../../../services/scans/libraryScanner.js';
import { saveMangaChapters, saveScannedLibrary } from '../../../services/scans/librarySaver.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import cache from '../../../util/cache.js';
import path from 'path';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../services/activities.js';
import {
    completeJob,
    generateJobId,
    getActiveJob,
    getAllJobs,
    getJob,
    setActiveJob,
    setJob,
    updateJob,
    weightedProgress,
} from '../../../services/jobs.js';
import { DATA_PATH } from '../../../util/env.js';
import { fetchServerSettings } from '../../../services/settings.js';
import { renameZipToCbz } from '../../../services/scans/renameZips.js';
import {
    createFullScanReporter,
    createMangaScanReporter,
} from '../../../services/scans/reporters.js';
import {
    directlySupportedChapterTypes,
    ScannedChapterType,
} from '../../../../common/interfaces/Scans.js';
import { convertIncompatibleChapters } from '../../../services/scans/convertIncompatible.js';
import fs from 'fs/promises';
import { MetadataService } from '../../../services/MetadataService.js';
import { CoverPathService } from '../../../services/CoverPathService.js';
import {
    isGoScannerAvailable,
    scanLibraryWithGoScanner,
    scannerCoversCachePath,
} from '../../../services/scans/goScanner.js';

const router = express.Router();

router.use(authenticate());
router.use(requireRole('admin'));

/**
 * @openapi
 * /scans/fullscan:
 *   post:
 *     summary: Start a full scan of the library
 *     description: Start a background full scan. Returns 202 with a Location header to poll progress.
 *     tags: [Scan]
 *     responses:
 *       202:
 *         description: Scan accepted
 *         headers:
 *           Location:
 *             schema: { type: string }
 *             description: URL to poll job status
 *       303:
 *         description: A scan is already running; See Other to the active job
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.post('/fullscan', async (req, res) => {
    try {
        const active = getActiveJob();
        if (active && ['queued', 'running'].includes(active.status)) {
            return res.status(303).set('Location', `/api/v1/scans/jobs/${active.id}`).end();
        }

        const id = generateJobId();
        const job = {
            id,
            kind: 'fullscan' as const,
            status: 'queued' as const,
            phase: 'enumerating' as const,
            progress: 0,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            userId: (req as any).user?.id,
        };
        setJob(job);
        setActiveJob(id);

        logger.info(`Starting scan of the library (job ${id})...`);
        createActivity({
            level: 'info',
            name: 'Full scan started',
            type: 'FullScanStarted',
            userId: job.userId,
        });

        setImmediate(async () => {
            const started = Date.now();
            updateJob(id, { status: 'running', startedAt: started });

            try {
                const reporter = createFullScanReporter(id);

                const serverSettings = await fetchServerSettings();
                const start = new Date();

                const useGoScanner = isGoScannerAvailable();
                logger.info(
                    `Scanning library with the ${useGoScanner ? 'Go' : 'built-in TypeScript'} scanner (job ${id})...`
                );

                let scannedLibrary = useGoScanner
                    ? await scanLibraryWithGoScanner(
                          DATA_PATH,
                          serverSettings.concurrencyLimit,
                          serverSettings.saveChapterCoversSeparately,
                          reporter
                      )
                    : await scanLibrary(DATA_PATH, serverSettings.concurrencyLimit, reporter);

                if (serverSettings.convertUnsupportedToCbz) {
                    await convertIncompatibleChapters(
                        scannedLibrary,
                        serverSettings.concurrencyLimit,
                        serverSettings.deleteOriginalAfterConversion,
                        DATA_PATH,
                        reporter
                    );
                } else {
                    // Filter out Unsupported chapters (if conversion is disabled)
                    for (const manga of scannedLibrary.mangas) {
                        manga.chapters = manga.chapters.filter((ch) =>
                            directlySupportedChapterTypes.includes(ch.type)
                        );
                    }
                    scannedLibrary.mangas = scannedLibrary.mangas.filter(
                        (m) => m.chapters.length > 0
                    );
                }

                if (serverSettings.renameZipToCbz) {
                    scannedLibrary = await renameZipToCbz(
                        scannedLibrary,
                        serverSettings.concurrencyLimit,
                        DATA_PATH,
                        reporter
                    );
                }

                const metadataService = new MetadataService(serverSettings.metadataProviders);

                await saveScannedLibrary(
                    scannedLibrary,
                    metadataService,
                    serverSettings.metadataFetchConcurrency || serverSettings.concurrencyLimit,
                    serverSettings.saveChapterCoversSeparately,
                    serverSettings.createOptimisedMangaCovers,
                    reporter
                );

                const timeElapsed = Date.now() - start.getTime();
                const foundChapters = scannedLibrary.mangas.reduce(
                    (acc, m) => acc + m.chapters.length,
                    0
                );

                logger.info(
                    `Full scan completed (job ${id}). Found ${scannedLibrary.mangas.length} mangas, ${foundChapters} chapters in ${timeElapsed}ms.`
                );

                cache.del('mangas_list');

                createActivity({
                    level: 'info',
                    name: 'Full scan completed',
                    type: 'FullScanCompleted',
                    userId: job.userId,
                });

                updateJob(id, { progress: 1, phase: 'finalizing' });
                completeJob(id, 'succeeded');
            } catch (e: any) {
                logger.error(`Error during full scan (job ${id}): ${e?.stack || e}`);
                completeJob(id, 'failed', e?.message || 'Unknown error');
            }
        });

        res.status(202)
            .set({ Location: `/scans/${id}`, 'Retry-After': '2' })
            .json({ id, status: 'queued' });
    } catch (error) {
        logger.error('Failed to start scan:', error);
        res.status(500).json({ error: 'Failed to start scan.' });
    }
});

/**
 * @openapi
 * /scans/mangas/{mangaid}:
 *   post:
 *     summary: Start a background scan for a specific manga
 *     tags: [Scan]
 *     parameters:
 *       - in: path
 *         name: mangaid
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       202:
 *         description: Scan accepted
 *         headers:
 *           Location:
 *             schema: { type: string }
 *             description: URL to poll job status
 *       303:
 *         description: Another scan is already running; Location points to that job
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.post('/mangas/:mangaid', async (req, res) => {
    try {
        const active = getActiveJob();
        if (active && ['queued', 'running'].includes(active.status)) {
            return res.status(303).set('Location', `/api/v1/scans/jobs/${active.id}`).end();
        }

        const mangaId = req.params.mangaid;
        if (!mangaId) {
            return res.status(400).json({ error: 'Invalid manga id.' });
        }

        const manga = await db.Mangas.findOne({ where: { id: mangaId } });
        if (!manga) return res.status(404).json({ error: 'Manga not found.' });

        const title: string = manga.getDataValue('title');

        const id = generateJobId();
        const job = {
            id,
            kind: 'mangaScan' as const,
            status: 'queued' as const,
            phase: 'scanning' as const,
            progress: 0,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            userId: (req as any).user?.id,
            mangaId,
            mangaTitle: title,
        };
        setJob(job);
        setActiveJob(id);

        logger.info(`Starting manga scan (job ${id}) for manga #${mangaId} (${title})`);
        createActivity({
            level: 'info',
            name: `Manga scan started: ${title}`,
            type: 'MangaScanStarted',
            userId: job.userId,
        });

        setImmediate(async () => {
            updateJob(id, { status: 'running', startedAt: Date.now() });

            try {
                const settings = await fetchServerSettings();

                updateJob(id, { phase: 'scanning' });

                let scanResult = await scanManga(
                    path.join(DATA_PATH, title),
                    title,
                    DATA_PATH,
                    settings.concurrencyLimit
                );

                if (!scanResult) {
                    throw new Error('No chapters found during scan.');
                }

                let scannedLibrary = { mangas: [scanResult] };

                const reporter = createMangaScanReporter(id);

                if (settings.convertUnsupportedToCbz) {
                    await convertIncompatibleChapters(
                        scannedLibrary,
                        settings.concurrencyLimit,
                        settings.deleteOriginalAfterConversion,
                        DATA_PATH,
                        reporter
                    );
                } else {
                    scannedLibrary.mangas[0].chapters = scannedLibrary.mangas[0].chapters.filter(
                        (ch) =>
                            ch.type === ScannedChapterType.CBZ ||
                            ch.type === ScannedChapterType.Folder
                    );
                    if (scannedLibrary.mangas[0].chapters.length === 0) {
                        throw new Error('No supported chapters found after filtering.');
                    }
                }

                if (settings.renameZipToCbz) {
                    scannedLibrary = await renameZipToCbz(
                        scannedLibrary,
                        settings.concurrencyLimit,
                        DATA_PATH,
                        reporter
                    );
                }

                scanResult = scannedLibrary.mangas[0];

                updateJob(id, {
                    totalManga: 1,
                    scannedManga: 1,
                    scannedChapters: scanResult.chapters.length,
                    progress: weightedProgress({
                        enumerating: 1,
                        scanning: 1,
                        converting: 1,
                        renaming: 1,
                    }),
                });

                await saveMangaChapters(
                    mangaId,
                    scanResult.chapters,
                    settings.concurrencyLimit,
                    settings.saveChapterCoversSeparately,
                    reporter
                );

                cache.del('manga:' + mangaId);

                updateJob(id, { progress: 1, phase: 'finalizing' });
                completeJob(id, 'succeeded');

                logger.info(
                    `Manga scan completed (job ${id}) for manga #${mangaId} (${title}). Chapters: ${scanResult.chapters.length}`
                );

                createActivity({
                    level: 'info',
                    name: `Manga scan completed: ${title}`,
                    type: 'MangaScanCompleted',
                    userId: job.userId,
                });
            } catch (e: any) {
                logger.error(`Error during manga scan (job ${id}): ${e?.stack || e}`);
                completeJob(id, 'failed', e?.message || 'Unknown error');
            }
        });

        return res
            .status(202)
            .set({ Location: `/api/v1/scans/jobs/${id}`, 'Retry-After': '2' })
            .json({ id, status: 'queued' });
    } catch (error) {
        logger.error('Failed to start manga scan:', error);
        res.status(500).json({ error: 'Failed to start manga scan.' });
    }
});

/**
 * @openapi
 * /scans/jobs:
 *   get:
 *     summary: Get a list of all scan jobs
 *     tags: [Scan]
 *     responses:
 *       200:
 *         description: List of scan jobs
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/ScanJob'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/jobs', (req, res) => {
    const jobs = getAllJobs();
    res.json(jobs);
});

/**
 * @openapi
 * /scans/jobs/{id}:
 *   get:
 *     summary: Get the status of a scan job
 *     tags: [Scan]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Scan job found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ScanJob'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/jobs/:id', (req, res) => {
    const { id } = req.params;
    const idNum = parseInt(id, 10);
    if (isNaN(idNum)) {
        return res.status(400).json({ error: 'Invalid job ID.' });
    }

    const job = getJob(idNum);

    if (!job) {
        return res.status(404).json({ error: 'Job not found.' });
    }

    res.json(job);
});

/**
 * @openapi
 * /scans/chaptercovers:
 *   delete:
 *     summary: Delete all saved chapter covers
 *     description: Deletes all chapter cover saved seperately from chapters in the library. Does not delete manga covers or chapter covers embedded in chapter folders or CBZ files.
 *     tags: [Scan]
 *     responses:
 *       204:
 *         description: Chapter covers deleted successfully
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.delete('/chaptercovers', async (req, res) => {
    try {
        await deleteChapterCovers();

        res.status(204).send();
    } catch (error) {
        logger.error('Failed to delete chapter covers:', error);
        res.status(500).json({ error: 'Failed to delete chapter covers.' });
    }
});

async function deleteChapterCovers() {
    // Also clear the Go scanner's cover cache, otherwise the next scan would reuse the old covers.
    await fs.rm(scannerCoversCachePath, { recursive: true, force: true });

    const dir = await CoverPathService.getChapterCoversDirectory();
    const entries = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isFile() && entry.name.endsWith('.webp')) {
            try {
                await fs.unlink(fullPath);
            } catch (err) {
                logger.warn(`Failed to delete ${fullPath}:`, err);
            }
        }
    }
}

/**
 * @openapi
 * /scans/mangacovers:
 *   delete:
 *     summary: Delete all saved manga covers
 *     description: Deletes all manga covers saved separately from chapters in the library. Does not delete chapter covers or chapter covers embedded in chapter folders or CBZ files.
 *     tags: [Scan]
 *     responses:
 *       204:
 *         description: Manga covers deleted successfully
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.delete('/mangacovers', async (req, res) => {
    try {
        await deleteMangaCovers();

        res.status(204).send();
    } catch (error) {
        logger.error('Failed to delete manga covers:', error);
        res.status(500).json({ error: 'Failed to delete manga covers.' });
    }
});

async function deleteMangaCovers() {
    const dir = await CoverPathService.getMangaCoversDirectory();
    const entries = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isFile() && entry.name.endsWith('.webp')) {
            try {
                await fs.unlink(fullPath);
            } catch (err) {
                logger.warn(`Failed to delete ${fullPath}:`, err);
            }
        }
    }
}

export default router;
