import express, { Request, Response } from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { fetchServerSettings } from '../../../services/settings.js';
import { isMetadataProvider } from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import { MetadataService } from '../../../services/MetadataService.js';
import logger from '../../../util/logging/logger.js';
import { MangaBakaDownloadService } from '../../../services/MangaBakaDownloadService.js';

const metadataRouter = express.Router();

metadataRouter.use(authenticate());

/**
 * @openapi
 * /metadata/mangabaka:
 *   get:
 *     summary: Status of the local MangaBaka database
 *     description: Scans match series against this database. While it's missing, scans wait for the download.
 *     tags: [Metadata]
 *     responses:
 *       200:
 *         description: Database status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 enabled: { type: boolean }
 *                 available: { type: boolean }
 *                 downloading: { type: boolean }
 *                 phase:
 *                   type: string
 *                   enum: [checking, downloading, verifying, extracting, indexing]
 *                 progress: { type: number, minimum: 0, maximum: 1 }
 *                 error: { type: string }
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 */
metadataRouter.get('/mangabaka', requireRole('admin'), async (req: Request, res: Response) => {
    res.json(await MangaBakaDownloadService.getStatus());
});

/**
 * @openapi
 * /metadata/mangabaka/download:
 *   post:
 *     summary: Download the local MangaBaka database again
 *     description: Starts the download in the background, e.g. to retry after it failed.
 *     tags: [Metadata]
 *     responses:
 *       202:
 *         description: Download started, or already running
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 */
metadataRouter.post(
    '/mangabaka/download',
    requireRole('admin'),
    async (req: Request, res: Response) => {
        MangaBakaDownloadService.downloadMangabakaSqlite().catch((err) =>
            logger.error('Manual Mangabaka download failed:', err)
        );
        res.status(202).json(await MangaBakaDownloadService.getStatus());
    }
);

/**
 * @openapi
 * /metadata/fetch:
 *   get:
 *     summary: Fetch metadata from services for a specific title
 *     description: This endpoint retrieves metadata for a specific title from various metadata providers. This endpoint is meant for testing purposes and may not return complete or accurate data.
 *     tags: [Metadata]
 *     parameters:
 *       - in: query
 *         name: title
 *         required: true
 *         schema:
 *           type: string
 *           example: "My Hero Academia"
 *     responses:
 *       200:
 *         description: Metadata fetched successfully
 *       404:
 *         description: Metadata not found
 *       500:
 *         description: Internal Server Error
 *       401:
 *         description: Unauthorized
 */
metadataRouter.get('/fetch', requireRole('admin'), async (req: Request, res: Response) => {
    try {
        const title = req.query.title as string;
        if (!title) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'Title query parameter is required.',
            });
        }

        const serverSettings = await fetchServerSettings();
        let metadataProviders = serverSettings.metadataProviders;
        if (req.query.metadataProviders && typeof req.query.metadataProviders === 'string') {
            const overrideProviders = req.query.metadataProviders as string;
            metadataProviders = overrideProviders
                .split(',')
                .map((provider) => provider.trim())
                .filter(isMetadataProvider);
        }

        if (metadataProviders.length === 0) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'No valid metadata providers configured.',
            });
        }

        const metadataService = new MetadataService(metadataProviders);
        const data = await metadataService.fetchMetadata(title);

        if (!data) {
            return res.status(404).json({
                error: 'Not Found',
                message: `No metadata found for title: ${title}`,
            });
        }

        res.json(data);
    } catch (error) {
        logger.error('Error fetching metadata:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: `Failed to fetch metadata for title: ${req.query.title}`,
        });
    }
});

/**
 * @openapi
 * /metadata/search:
 *   get:
 *     summary: Search metadata from services
 *     description: This endpoint searches for metadata from various metadata providers based on a query string.
 *     tags: [Metadata]
 *     parameters:
 *       - in: query
 *         name: query
 *         required: true
 *         schema:
 *           type: string
 *           example: "One Piece"
 *       - in: query
 *         name: provider
 *         required: false
 *         schema:
 *           $ref: '#/components/schemas/MetaDataProvider'
 *         description: Optional metadata provider to use for the search. If not provided, the first configured provider will be used.
 *     responses:
 *       200:
 *         description: Metadata search results
 *       400:
 *         $ref: '#/components/responses/400'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
metadataRouter.get('/search', async (req: Request, res: Response) => {
    const query = req.query.query as string;
    if (!query) {
        return res.status(400).json({
            error: 'Bad Request',
            message: 'Query parameter is required.',
        });
    }

    try {
        const serverSettings = await fetchServerSettings();
        let metadataProvider = serverSettings.metadataProviders[0];
        if (
            req.query.provider &&
            typeof req.query.provider === 'string' &&
            isMetadataProvider(req.query.provider)
        ) {
            metadataProvider = req.query.provider;
        }

        const data = await MetadataService.searchMetadata(query, metadataProvider);

        if (!data || data.length === 0) {
            return res.status(200).json({
                items: [],
                total: 0,
                provider: metadataProvider,
            });
        }

        res.json({
            items: data,
            total: data.length,
            provider: metadataProvider,
        });
    } catch (error) {
        logger.error('Error searching metadata:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: `Failed to search metadata for query: ${query}`,
        });
    }
});

export default metadataRouter;
