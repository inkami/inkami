import express from 'express';
import path from 'path';
import { CONFIG_PATH } from '../../../util/env.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import scanRouter from './scan.js';
import seriesRouter from './series/index.js';
import booksRouter from './books/index.js';
import userRouter from './users.js';
import readingRouter from './reading.js';
import activityRouter from './activities.js';
import sessionsRouter from './sessions.js';
import statsRouter from './stats.js';
import settingsRouter from './settings.js';
import apiKeysRouter from './apiKeys.js';
import tagsRouter from './tags.js';
import readingListsRouter from './readingLists.js';
import homeRouter from './home.js';
import userSettingsRouter from './userSettings.js';
import metadataRouter from './metadata.js';
import totpRouter from './totp.js';
import webhookRouter from './webhooks.js';
import logoRouter from './logo.js';
import authRouter from './auth.js';
import shelvesRouter from './shelves.js';
import { VERSION } from '@inkami/shared/version';
import { defaultSettings, fetchServerSettings } from '../../../services/settings.js';
import { getLogoVersion } from '../../../services/branding.js';

const router = express.Router();

/**
 * @openapi
 * /about:
 *   get:
 *     summary: Identify the server
 *     description: Public, so clients can show the server's name and logo before signing in.
 *     tags: [Branding]
 *     responses:
 *       200:
 *         description: Server info
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *                 version:
 *                   type: string
 *                 name:
 *                   type: string
 *                   example: Inkami
 *                 logoVersion:
 *                   type: integer
 *                   nullable: true
 *                   description: Pass as ?v= to /logo; null when the default logo is used.
 */
router.get('/about', async (req, res) => {
    const name = await fetchServerSettings()
        .then((s) => s.serverName)
        .catch(() => defaultSettings.serverName);
    res.json({ status: 'ok', version: VERSION, name, logoVersion: await getLogoVersion() });
});

router.use('/auth', authRouter);
router.use('/logo', logoRouter);
router.use('/scans', scanRouter);
router.use('/series', seriesRouter);
router.use('/books', booksRouter);
router.use('/users', userRouter);
router.use('/users/me/totp', totpRouter);
router.use('/reading', readingRouter);
router.use('/activities', activityRouter);
router.use('/sessions', sessionsRouter);
router.use('/stats', statsRouter);
router.use('/settings', settingsRouter);
router.use('/apikeys', apiKeysRouter);
router.use('/tags', tagsRouter);
router.use('/readinglists', readingListsRouter);
router.use('/home', homeRouter);
router.use('/usersettings', userSettingsRouter);
router.use('/metadata', metadataRouter);
router.use('/webhooks', webhookRouter);
router.use('/shelves', shelvesRouter);

router.get('/logs/download', authenticate(), requireRole('admin'), (req, res) => {
    const logFilePath = path.join(CONFIG_PATH, 'logs', 'combined.log');

    res.download(logFilePath, 'inkami.log', (err) => {
        if (err) res.status(500).json({ error: 'Failed to download log file' });
    });
});

router.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: 'The requested resource does not exist.',
    });
});

export default router;
