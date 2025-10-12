import express, { Request, Response } from 'express';
import scanRouter from './scan.js';
import mangaRouter from './mangas.js';
import chaptersRouter from './chapters.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import userRouter from './users.js';
import readingRouter from './reading.js';
import activityRouter from './activities.js';
import sessionsRouter from './sessions.js';
import statsRouter from './stats.js';
import settingsRouter from './settings.js';
import apiKeysRouter from './apiKeys.js';
import tagsRouter from './tags.js';
import readingListsRouter from './readingLists.js';
import userSettingsRouter from './userSettings.js';
import { MetadataService } from '../../../services/MetadataService.js';
import { fetchServerSettings } from '../../../services/settings.js';
import { isMetadataProvider } from '../../../../common/interfaces/MetadataSevriceAttributes.js';

const router = express.Router();

router.get('/status', (req, res) => {
    res.json({ status: 'ok' });
});

router.use('/scans', scanRouter);
router.use('/mangas', mangaRouter);
router.use('/chapters', chaptersRouter);
router.use('/users', userRouter);
router.use('/reading', readingRouter);
router.use('/activities', activityRouter);
router.use('/sessions', sessionsRouter);
router.use('/stats', statsRouter);
router.use('/settings', settingsRouter);
router.use('/apikeys', apiKeysRouter);
router.use('/tags', tagsRouter);
router.use('/readinglists', readingListsRouter);
router.use('/usersettings', userSettingsRouter);

/**
 * @openapi
 * /fetchmetadata:
 *   get:
 *     summary: Fetch metadata from services for a specific title
 *     description: This endpoint retrieves metadata for a specific title from various metadata providers. This endpoint is meant for testing purposes and may not return complete or accurate data.
 *     tags: [Misc]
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
router.get(
    '/fetchmetadata',
    authenticate(),
    requireRole('admin'),
    async (req: Request, res: Response) => {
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
    }
);

router.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: 'The requested resource does not exist.',
    });
});

export default router;
