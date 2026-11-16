import express, { Request, Response } from 'express';
import {
    defaultSettings,
    fetchServerSettings,
    ServerSettings,
} from '../../../services/settings.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { db } from '../../../db/initDatabase.js';
import { body } from 'express-validator';
import cache from '../../../util/cache.js';
import { jsTypeToDbType } from '../../../util/jsTypeToDbType.js';

const SERVER_NAME_MAX_LENGTH = 64;

const settingsRouter = express.Router();

settingsRouter.use(authenticate());
settingsRouter.use(requireRole('admin'));

/**
 * @openapi
 * /settings:
 *   get:
 *     summary: Get server settings
 *     tags: [Settings]
 *     responses:
 *       200:
 *         description: Successfully fetched server settings
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 settingskey:
 *                   type: string
 *                   description: The value of the setting
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
settingsRouter.get('/', async (req, res) => {
    try {
        const settings = await fetchServerSettings();
        res.json(settings);
    } catch (error) {
        logger.error('Failed to fetch server settings:', error);
        res.status(500).json({ error: 'Failed to fetch server settings.' });
    }
});

/**
 * @openapi
 * /settings/{key}:
 *   get:
 *     summary: Get a specific server setting
 *     tags: [Settings]
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         description: The key of the setting to retrieve
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Successfully fetched server setting
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 key:
 *                   type: string
 *                   description: The key of the setting
 *                 value:
 *                   type: string
 *                   description: The value of the setting
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
settingsRouter.get('/:key', async (req, res) => {
    const { key } = req.params;

    try {
        const settings = await fetchServerSettings();
        const value = settings[key as keyof ServerSettings];
        if (value === undefined) {
            return res.status(404).json({ error: `Setting not found: ${key}` });
        }
        res.json({ key, value });
    } catch (error) {
        logger.error('Failed to fetch server settings:', error);
        res.status(500).json({ error: 'Failed to fetch server settings.' });
    }
});

/**
 * @openapi
 * /settings/{key}:
 *   put:
 *     summary: Update a specific server setting
 *     tags: [Settings]
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         description: The key of the setting to update
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               value:
 *                 type: string
 *                 description: The new value of the setting
 *               type:
 *                 type: string
 *                 description: The type of the setting
 *                 enum: [string, number, boolean, json]
 *     responses:
 *       200:
 *         description: Successfully updated server setting
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                  message:
 *                    type: string
 *                    description: A message indicating the result of the operation
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
settingsRouter.put(
    '/:key',
    [
        body('value').exists().withMessage('Value is required'),
        body('type')
            .optional()
            .isString()
            .withMessage('Type must be a string')
            .isIn(['string', 'number', 'boolean', 'json'])
            .withMessage('Invalid type'),
    ],
    async (req: Request<{ key: string }>, res: Response) => {
        const { key } = req.params;
        const { value } = req.body;

        if (!(key in defaultSettings)) {
            return res.status(400).json({ error: `Invalid setting key: ${key}` });
        }

        const expectedType = jsTypeToDbType(defaultSettings[key as keyof ServerSettings]);
        const providedType = jsTypeToDbType(value);

        if (expectedType !== providedType) {
            return res.status(400).json({
                error: `Type mismatch for '${key}'. Expected ${expectedType}, got ${providedType}`,
            });
        }

        if (key === 'serverName') {
            const name = String(value).trim();
            if (!name || name.length > SERVER_NAME_MAX_LENGTH) {
                return res.status(400).json({
                    error: `Server name must be between 1 and ${SERVER_NAME_MAX_LENGTH} characters`,
                });
            }
            req.body.value = name;
        }

        try {
            cache.del('server-settings');

            const [setting, created] = await db.ServerSettings.upsert(
                {
                    key,
                    value: req.body.value,
                    type: expectedType,
                },
                { returning: true }
            );

            res.json({
                message: created ? 'Setting created' : 'Setting updated',
                setting,
            });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Failed to update setting' });
        }
    }
);

export default settingsRouter;
