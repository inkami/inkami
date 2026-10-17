import express from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { visibleMangaWhere } from '../../../../services/access.js';
import { db } from '../../../../db/initDatabase.js';
import { col, fn } from 'sequelize';
import ISO6391 from 'iso-639-1';
import logger from '../../../../util/logging/logger.js';

export const router = express.Router();

/**
 * @openapi
 * /mangas/filters/languages:
 *   get:
 *     summary: Get manga languages
 *     description: Retrieve a list of distinct languages used in mangas.
 *     tags: [Mangas]
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   code:
 *                     type: string
 *                     description: ISO 639-1 language code
 *                     example: en
 *                   name:
 *                     type: string
 *                     description: Language name
 *                     example: English
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/languages', authenticate(), async (req, res) => {
    try {
        const languages = await db.Mangas.findAll({
            attributes: [[fn('DISTINCT', col('language')), 'language']],
            where: await visibleMangaWhere((req as any).user),
        });
        const isoLanguages = ISO6391.getAllCodes();
        const languageList = languages
            .map((lang) => lang.getDataValue('language'))
            .filter((lang) => lang !== null && lang !== undefined && lang.trim() !== '')
            .filter((lang) => lang && isoLanguages.includes(lang.trim().toLowerCase()))
            .sort((a, b) => a.localeCompare(b))
            .map((lang) => ({
                code: lang,
                name: ISO6391.getName(lang) || lang,
            }));
        return res.json(languageList);
    } catch (error) {
        logger.error('Error fetching languages:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /mangas/filters/authors:
 *   get:
 *     summary: Get manga authors
 *     description: Retrieve a list of distinct authors of mangas.
 *     tags: [Mangas]
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   name:
 *                     type: string
 *                     description: Author name
 *                     example: John Doe
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/authors', authenticate(), async (req, res) => {
    try {
        const authors = await db.Mangas.findAll({
            attributes: [[fn('DISTINCT', col('author')), 'author']],
            where: await visibleMangaWhere((req as any).user),
        });
        const authorList = authors
            .map((author) => author.getDataValue('author'))
            .filter((author) => author !== null && author !== undefined && author.trim() !== '')
            .sort((a, b) => a.localeCompare(b))
            .map((author) => ({
                name: author,
            }));
        return res.json(authorList);
    } catch (error) {
        logger.error('Error fetching authors:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /mangas/filters/artists:
 *   get:
 *     summary: Get manga artists
 *     description: Retrieve a list of distinct artists of mangas.
 *     tags: [Mangas]
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   name:
 *                     type: string
 *                     description: Artist name
 *                     example: Jane Doe
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/artists', authenticate(), async (req, res) => {
    try {
        const artists = await db.Mangas.findAll({
            attributes: [[fn('DISTINCT', col('artist')), 'artist']],
            where: await visibleMangaWhere((req as any).user),
        });
        const artistList = artists
            .map((artist) => artist.getDataValue('artist'))
            .filter((artist) => artist !== null && artist !== undefined && artist.trim() !== '')
            .sort((a, b) => a.localeCompare(b))
            .map((artist) => ({
                name: artist,
            }));
        return res.json(artistList);
    } catch (error) {
        logger.error('Error fetching artists:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
