import express from 'express';
import { fetchServerSettings, setServerSetting } from '../../../services/settings.js';
import { ThemeManager } from '../../../services/themes/ThemeManager.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import logger from '../../../util/logging/logger.js';
import multer from 'multer';
import { CONFIG_PATH } from '../../../util/env.js';
import path from 'path';
import fs from 'fs';
import { themesPath } from '../../../util/paths.js';

const themeRouter = express.Router();

/**
 * @openapi
 * /api/v1/themes/activeTheme:
 *   get:
 *     summary: Get the currently active theme
 *     tags:
 *       - Themes
 *     responses:
 *       200:
 *         description: Successfully retrieved the active theme
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Theme'
 *       500:
 *         $ref: '#/components/responses/500'
 */
themeRouter.get('/activeTheme', async (req, res) => {
    try {
        const settings = await fetchServerSettings();
        res.json(settings.theme);
    } catch (error) {
        logger.error('Error fetching active theme:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/themes/themeSchema:
 *   get:
 *     summary: Get the theme schema (structure of theme settings)
 *     tags:
 *       - Themes
 *     responses:
 *       200:
 *         description: Successfully retrieved the theme schema
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ThemeSchema'
 *       500:
 *         $ref: '#/components/responses/500'
 */
themeRouter.get('/themeSchema', async (req, res) => {
    try {
        const schema = ThemeManager.getThemeSchema();
        res.json(schema);
    } catch (error) {
        logger.error('Error fetching theme schema:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/themes:
 *   get:
 *     summary: List all available themes
 *     tags:
 *       - Themes
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of themes
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 builtin:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Theme'
 *                 custom:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Theme'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
themeRouter.get('/', authenticate(), requireRole('admin'), async (req, res) => {
    try {
        const themes = ThemeManager.getThemes();
        themes.builtin.sort((a, b) => {
            if (a.slug === 'inkami-green') return -1;
            if (b.slug === 'inkami-green') return 1;
            return 0;
        });
        res.json(themes);
    } catch (error) {
        logger.error('Error fetching themes:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/themes/{slug}:
 *   get:
 *     summary: Get a theme by slug
 *     tags:
 *       - Themes
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Theme retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Theme'
 *       400:
 *         $ref: '#/components/responses/400'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
themeRouter.get('/:slug', authenticate(), requireRole('admin'), async (req, res) => {
    try {
        const slug = req.params.slug;
        if (!slug) return res.status(400).json({ error: 'Theme slug is required' });
        const themes = ThemeManager.getThemes();
        const allThemes = [...themes.builtin, ...themes.custom];
        const theme = allThemes.find((t) => t.slug === slug);
        if (!theme) return res.status(404).json({ error: 'Theme not found' });
        res.json(theme);
    } catch (error) {
        logger.error('Error fetching theme by slug:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/themes/activeTheme:
 *   put:
 *     summary: Update the active theme
 *     tags:
 *       - Themes
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       description: Theme slug to set as active
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               slug:
 *                 type: string
 *             required:
 *               - slug
 *     responses:
 *       200:
 *         description: Active theme updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 theme:
 *                   $ref: '#/components/schemas/Theme'
 *       400:
 *         $ref: '#/components/responses/400'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
themeRouter.put('/activeTheme', authenticate(), requireRole('admin'), async (req, res) => {
    try {
        const slug = req.body.slug;
        if (!slug) return res.status(400).json({ error: 'Theme slug is required' });
        const themes = ThemeManager.getThemes();
        const allThemes = [...themes.builtin, ...themes.custom];
        const theme = allThemes.find((t) => t.slug === slug);
        if (!theme) return res.status(404).json({ error: 'Theme not found' });

        await setServerSetting('theme', theme);

        res.json({ message: 'Active theme updated', theme });
    } catch (error) {
        logger.error('Error updating active theme:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

const jsonStorage = multer.diskStorage({
    destination: (_, __, cb) => cb(null, path.join(CONFIG_PATH, 'temp')),
    filename: (_, file, cb) => {
        const currentTimeName = Date.now().toString();
        const ext = path.extname(file.originalname);
        const base = path.basename(file.originalname, ext).replace(/\s+/g, '-');
        cb(null, `${base}-${currentTimeName}${ext}`);
    },
});

const jsonUpload = multer({
    storage: jsonStorage,
    fileFilter: (_, file, cb) => {
        const ok = /^(application\/json)$/.test(file.mimetype);
        if (!ok) return cb(null, false);
        cb(null, true);
    },
    limits: {
        fileSize: 1 * 1024 * 1024, // 1 MB file size limit
    },
});

themeRouter.post(
    '/',
    authenticate(),
    requireRole('admin'),
    jsonUpload.single('file'),
    async (req, res) => {
        try {
            const file = req.file;
            if (!file) {
                return res.status(400).json({ error: 'Invalid or missing theme file!' });
            }

            try {
                JSON.parse(fs.readFileSync(file.path, 'utf-8'));
            } catch {
                return res.status(400).json({ error: 'Uploaded file is not valid JSON!' });
            }

            let isValidTheme;
            try {
                isValidTheme = ThemeManager.validateThemeFile(file.path);
            } catch {
                return res.status(400).json({ error: 'Theme validation failed!' });
            }

            if (!isValidTheme) {
                return res
                    .status(400)
                    .json({ error: 'Uploaded theme is not a valid Inkami theme!' });
            }

            if (!fs.existsSync(themesPath)) fs.mkdirSync(themesPath, { recursive: true });
            const destPath = path.join(themesPath, path.basename(file.path));
            fs.renameSync(file.path, destPath);

            res.status(201).json({ message: 'Custom theme added' });
        } catch (error) {
            logger.error('Error adding custom theme:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

export default themeRouter;
