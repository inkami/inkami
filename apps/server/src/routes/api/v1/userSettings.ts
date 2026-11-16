import express from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import logger from '../../../util/logging/logger.js';
import { UserSettings, UserSettingsService } from '../../../services/UserSettingsService.js';
import { body, validationResult } from 'express-validator';
import { Request, Response } from 'express';
import { jsTypeToDbType } from '../../../util/jsTypeToDbType.js';
import { db } from '../../../db/initDatabase.js';

const userSettingsRouter = express.Router();

userSettingsRouter.use(authenticate());

/**
 * @openapi
 * /usersettings:
 *   get:
 *     summary: Get user settings
 *     tags: [UserSettings]
 *     responses:
 *       200:
 *         description: Successfully fetched user settings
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
userSettingsRouter.get('/', async (req, res) => {
    const userId = req.user?.id;
    if (!userId) return res.status(403).json({ error: 'Forbidden' });

    try {
        const settings = await UserSettingsService.getUserSettings(userId);
        res.json(settings);
    } catch (error) {
        logger.error('Failed to fetch user settings:', error);
        res.status(500).json({ error: 'Failed to fetch user settings.' });
    }
});

/**
 * @openapi
 * /usersettings/{key}:
 *   get:
 *     summary: Get a specific user setting
 *     tags: [UserSettings]
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         description: The key of the setting to retrieve
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Successfully fetched user setting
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
userSettingsRouter.get('/:key', async (req, res) => {
    const { key } = req.params;
    const userId = req.user?.id;
    if (!userId) return res.status(403).json({ error: 'Forbidden' });

    try {
        const settings = await UserSettingsService.getUserSettings(userId);
        const value = settings[key as keyof UserSettings];
        if (value === undefined) {
            return res.status(404).json({ error: `Setting not found: ${key}` });
        }
        res.json({ key, value });
    } catch (error) {
        logger.error('Failed to fetch user settings:', error);
        res.status(500).json({ error: 'Failed to fetch user settings.' });
    }
});

/**
 * @openapi
 * /usersettings/{key}:
 *   put:
 *     summary: Update a specific user setting
 *     tags: [UserSettings]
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
 *         description: Successfully updated user setting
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
userSettingsRouter.put(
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
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const { key } = req.params;
            const { value } = req.body;
            const userId = req.user?.id;
            if (!userId) return res.status(403).json({ error: 'Forbidden' });
            const defaultSettings = await UserSettingsService.getDefaultSettings();

            if (!(key in defaultSettings)) {
                return res.status(400).json({ error: `Invalid setting key: ${key}` });
            }

            const expectedType = jsTypeToDbType(defaultSettings[key as keyof UserSettings]);
            const providedType = jsTypeToDbType(value);

            if (expectedType !== providedType) {
                return res.status(400).json({
                    error: `Type mismatch for '${key}'. Expected ${expectedType}, got ${providedType}`,
                });
            }

            const [setting, created] = await db.UserSettings.upsert(
                {
                    user_id: userId,
                    key,
                    value,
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

export default userSettingsRouter;
