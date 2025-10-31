import express from 'express';
import { fetchServerSettings, setServerSetting } from '../../../services/settings.js';
import { ThemeManager } from '../../../services/themes/ThemeManager.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import logger from '../../../util/logging/logger.js';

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

export default themeRouter;
