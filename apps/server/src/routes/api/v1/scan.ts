import express from 'express';
import { scanLibrary, scanSeries } from '../../../services/scans/libraryScanner.js';
import { saveSeriesBooks, saveScannedLibrary } from '../../../services/scans/librarySaver.js';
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
import { fetchServerSettings } from '../../../services/settings.js';
import { renameZipToCbz } from '../../../services/scans/renameZips.js';
import {
    createFullScanReporter,
    createSeriesScanReporter,
} from '../../../services/scans/reporters.js';
import { directlySupportedBookFormats } from '@inkami/shared/interfaces/Scans';
import { convertIncompatibleBooks } from '../../../services/scans/convertIncompatible.js';
import fs from 'fs/promises';
import { MetadataService } from '../../../services/MetadataService.js';
import { CoverPathService } from '../../../services/CoverPathService.js';
import {
    isGoScannerAvailable,
    scanLibraryWithGoScanner,
    scannerCoversCachePath,
} from '../../../services/scans/goScanner.js';
import { ScannedLibrary } from '@inkami/shared/interfaces/Scans';
import {
    checkFolder,
    getFolder,
    getFolders,
    invalidateShelfCaches,
    ShelfFolder,
} from '../../../services/shelves.js';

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

                const folders = await getFolders();
                if (folders.length === 0) {
                    logger.warn(`No shelf folders configured, nothing to scan (job ${id}).`);
                }

                const metadataService = new MetadataService(serverSettings.metadataProviders);
                let foundSeries = 0;
                let foundBooks = 0;

                for (const folder of folders) {
                    // Offline folders are skipped so their series are kept until the folder is back.
                    if (!(await checkFolder(folder.id))) {
                        logger.warn(`Skipping offline shelf folder ${folder.path} (job ${id}).`);
                        continue;
                    }

                    logger.info(`Scanning shelf folder ${folder.path} (job ${id})...`);
                    const scannedLibrary = await scanFolder(
                        folder,
                        useGoScanner,
                        serverSettings,
                        reporter
                    );

                    await saveScannedLibrary(
                        scannedLibrary,
                        folder,
                        metadataService,
                        serverSettings.metadataFetchConcurrency || serverSettings.concurrencyLimit,
                        serverSettings.saveBookCoversSeparately,
                        serverSettings.createOptimisedSeriesCovers,
                        reporter
                    );

                    foundSeries += scannedLibrary.series.length;
                    foundBooks += scannedLibrary.series.reduce((acc, m) => acc + m.books.length, 0);
                }

                const timeElapsed = Date.now() - start.getTime();

                logger.info(
                    `Full scan completed (job ${id}). Found ${foundSeries} series, ${foundBooks} books in ${timeElapsed}ms.`
                );

                invalidateShelfCaches();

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
 * /scans/series/{seriesid}:
 *   post:
 *     summary: Start a background scan for a specific series
 *     tags: [Scan]
 *     parameters:
 *       - in: path
 *         name: seriesid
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
router.post('/series/:seriesid', async (req, res) => {
    try {
        const active = getActiveJob();
        if (active && ['queued', 'running'].includes(active.status)) {
            return res.status(303).set('Location', `/api/v1/scans/jobs/${active.id}`).end();
        }

        const seriesId = req.params.seriesid;
        if (!seriesId) {
            return res.status(400).json({ error: 'Invalid series id.' });
        }

        const series = await db.Series.findOne({ where: { id: seriesId } });
        if (!series) return res.status(404).json({ error: 'Series not found.' });

        const title: string = series.getDataValue('title');
        const folder = await getFolder(series.getDataValue('folder_id'));
        if (!folder) return res.status(404).json({ error: 'Series not found.' });

        const id = generateJobId();
        const job = {
            id,
            kind: 'seriesScan' as const,
            status: 'queued' as const,
            phase: 'scanning' as const,
            progress: 0,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            userId: (req as any).user?.id,
            seriesId,
            seriesTitle: title,
        };
        setJob(job);
        setActiveJob(id);

        logger.info(`Starting series scan (job ${id}) for series #${seriesId} (${title})`);
        createActivity({
            level: 'info',
            name: `Series scan started: ${title}`,
            type: 'SeriesScanStarted',
            userId: job.userId,
        });

        setImmediate(async () => {
            updateJob(id, { status: 'running', startedAt: Date.now() });

            try {
                const settings = await fetchServerSettings();

                if (!(await checkFolder(folder.id))) {
                    throw new Error(`Shelf folder ${folder.path} is offline.`);
                }

                updateJob(id, { phase: 'scanning' });

                let scanResult = await scanSeries(
                    path.join(folder.path, title),
                    title,
                    folder.path,
                    settings.concurrencyLimit
                );

                if (!scanResult) {
                    throw new Error('No books found during scan.');
                }

                let scannedLibrary = { series: [scanResult] };

                const reporter = createSeriesScanReporter(id);

                if (settings.convertUnsupportedToCbz) {
                    await convertIncompatibleBooks(
                        scannedLibrary,
                        settings.concurrencyLimit,
                        settings.deleteOriginalAfterConversion,
                        folder.path,
                        reporter
                    );
                } else {
                    scannedLibrary.series[0].books = scannedLibrary.series[0].books.filter((book) =>
                        directlySupportedBookFormats.includes(book.format)
                    );
                    if (scannedLibrary.series[0].books.length === 0) {
                        throw new Error('No supported books found after filtering.');
                    }
                }

                if (settings.renameZipToCbz) {
                    scannedLibrary = await renameZipToCbz(
                        scannedLibrary,
                        settings.concurrencyLimit,
                        folder.path,
                        reporter
                    );
                }

                scanResult = scannedLibrary.series[0];

                updateJob(id, {
                    totalSeries: 1,
                    scannedSeries: 1,
                    scannedBooks: scanResult.books.length,
                    progress: weightedProgress({
                        enumerating: 1,
                        scanning: 1,
                        converting: 1,
                        renaming: 1,
                    }),
                });

                await saveSeriesBooks(
                    seriesId,
                    scanResult.books,
                    folder.path,
                    settings.concurrencyLimit,
                    settings.saveBookCoversSeparately,
                    reporter
                );

                cache.del('series:' + seriesId);

                updateJob(id, { progress: 1, phase: 'finalizing' });
                completeJob(id, 'succeeded');

                logger.info(
                    `Series scan completed (job ${id}) for series #${seriesId} (${title}). Books: ${scanResult.books.length}`
                );

                createActivity({
                    level: 'info',
                    name: `Series scan completed: ${title}`,
                    type: 'SeriesScanCompleted',
                    userId: job.userId,
                });
            } catch (e: any) {
                logger.error(`Error during series scan (job ${id}): ${e?.stack || e}`);
                completeJob(id, 'failed', e?.message || 'Unknown error');
            }
        });

        return res
            .status(202)
            .set({ Location: `/api/v1/scans/jobs/${id}`, 'Retry-After': '2' })
            .json({ id, status: 'queued' });
    } catch (error) {
        logger.error('Failed to start series scan:', error);
        res.status(500).json({ error: 'Failed to start series scan.' });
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
 * /scans/bookcovers:
 *   delete:
 *     summary: Delete all saved book covers
 *     description: Deletes all book covers saved separately from books in the library. Does not delete series covers or covers embedded in book folders or CBZ files.
 *     tags: [Scan]
 *     responses:
 *       204:
 *         description: Book covers deleted successfully
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.delete('/bookcovers', async (req, res) => {
    try {
        await deleteBookCovers();

        res.status(204).send();
    } catch (error) {
        logger.error('Failed to delete book covers:', error);
        res.status(500).json({ error: 'Failed to delete book covers.' });
    }
});

/**
 * Scans one shelf folder and applies the conversion and renaming settings to the result.
 */
async function scanFolder(
    folder: ShelfFolder,
    useGoScanner: boolean,
    serverSettings: Awaited<ReturnType<typeof fetchServerSettings>>,
    reporter: ReturnType<typeof createFullScanReporter>
): Promise<ScannedLibrary> {
    let scannedLibrary = useGoScanner
        ? await scanLibraryWithGoScanner(
              folder.path,
              serverSettings.concurrencyLimit,
              serverSettings.saveBookCoversSeparately ? String(folder.id) : null,
              reporter
          )
        : await scanLibrary(folder.path, serverSettings.concurrencyLimit, reporter);

    if (serverSettings.convertUnsupportedToCbz) {
        await convertIncompatibleBooks(
            scannedLibrary,
            serverSettings.concurrencyLimit,
            serverSettings.deleteOriginalAfterConversion,
            folder.path,
            reporter
        );
    } else {
        // Filter out unsupported books (if conversion is disabled)
        for (const series of scannedLibrary.series) {
            series.books = series.books.filter((book) =>
                directlySupportedBookFormats.includes(book.format)
            );
        }
        scannedLibrary.series = scannedLibrary.series.filter((m) => m.books.length > 0);
    }

    if (serverSettings.renameZipToCbz) {
        scannedLibrary = await renameZipToCbz(
            scannedLibrary,
            serverSettings.concurrencyLimit,
            folder.path,
            reporter
        );
    }

    return scannedLibrary;
}

async function deleteBookCovers() {
    // Also clear the Go scanner's cover cache, otherwise the next scan would reuse the old covers.
    await fs.rm(scannerCoversCachePath, { recursive: true, force: true });

    const dir = await CoverPathService.getBookCoversDirectory();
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
 * /scans/seriescovers:
 *   delete:
 *     summary: Delete all saved series covers
 *     description: Deletes all series covers saved separately from chapters in the library. Does not delete book covers or chapter covers embedded in chapter folders or CBZ files.
 *     tags: [Scan]
 *     responses:
 *       204:
 *         description: Series covers deleted successfully
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.delete('/seriescovers', async (req, res) => {
    try {
        await deleteSeriesCovers();

        res.status(204).send();
    } catch (error) {
        logger.error('Failed to delete series covers:', error);
        res.status(500).json({ error: 'Failed to delete series covers.' });
    }
});

async function deleteSeriesCovers() {
    const dir = await CoverPathService.getSeriesCoversDirectory();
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
