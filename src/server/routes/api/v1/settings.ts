import express, { Request, Response } from 'express';
import {
    defaultSettings,
    fetchServerSettings,
    ServerSettings,
} from '../../../features/settings.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { db } from '../../../db/initDatabase.js';
import { body } from 'express-validator';
import cache from '../../../util/cache.js';

const settingsRouter = express.Router();

settingsRouter.use(authenticate());
settingsRouter.use(requireRole('admin'));

const jsTypeToDbType = (val: any): string => {
    if (typeof val === 'number') return 'number';
    if (typeof val === 'boolean') return 'boolean';
    if (typeof val === 'object') return 'json';
    return 'string';
};

settingsRouter.get('/', async (req, res) => {
    try {
        const settings = await fetchServerSettings();
        res.json(settings);
    } catch (error) {
        logger.error('Failed to fetch server settings:', error);
        res.status(500).json({ error: 'Failed to fetch server settings.' });
    }
});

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
    async (req: Request, res: Response) => {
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

        try {
            cache.del('server-settings');

            const [setting, created] = await db.ServerSettings.upsert(
                {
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

export default settingsRouter;
