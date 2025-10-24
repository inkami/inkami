import express, { Request, Response } from 'express';
import logger from '../../../util/logging/logger.js';
import { col, fn, literal, Op, Order, where } from 'sequelize';
import { body, validationResult } from 'express-validator';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../services/activities.js';
import { getAllowedRatings } from '../../../util/allowedRatings.js';
import path from 'path';
import { CONFIG_PATH, DATA_PATH } from '../../../util/env.js';
import fs from 'fs';
import { SortableMangaAttributes } from '../../../../common/interfaces/MangaAttributes.js';
import { associateTagsWithManga } from '../../../util/tagManagement.js';
import { sequelize } from '../../../db/sequelize.js';
import sharp from 'sharp';
import { guessMimeType } from '../../../util/guessMimeType.js';
import multer from 'multer';
import fsPromises from 'fs/promises';
import {
    MANGA_COVER_HEIGHT,
    MANGA_COVER_WIDTH,
    SHARP_QUALITY,
} from '../../../util/optimisedCoverConstants.js';
import { IMAGE_RE } from '../../../util/imageIdentifier.js';
import { pipeline } from 'stream/promises';
import { fileTypeFromFile } from 'file-type';
import ISO6391 from 'iso-639-1';
import { CoverPathService } from '../../../services/CoverPathService.js';

const router = express.Router();

/**
 * @openapi
 * /mangas:
 *   get:
 *     summary: Get all mangas
 *     description: Retrieve a list of all mangas.
 *     tags: [Mangas]
 *     parameters:
 *       - in: query
 *         name: minimal
 *         required: false
 *         description: If true, only return manga IDs and names.
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: author
 *         required: false
 *         description: Filter by author name (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: artist
 *         required: false
 *         description: Filter by artist name (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         required: false
 *         description: Filter by manga status.
 *         schema:
 *           type: string
 *           enum: [ongoing, completed, hiatus, cancelled]
 *       - in: query
 *         name: content_rating
 *         required: false
 *         description: Filter by content rating.
 *         schema:
 *           type: string
 *           enum: [safe, suggestive, erotica, pornographic]
 *       - in: query
 *         name: language
 *         required: false
 *         description: Filter by language (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: nsfw
 *         required: false
 *         description: Filter by NSFW status.
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: tags
 *         required: false
 *         description: Filter by tag names (comma-separated, case-insensitive).
 *         schema:
 *           type: string
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Maximum number of results to return.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 50
 *       - in: query
 *         name: offset
 *         required: false
 *         description: Number of results to skip (for pagination).
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/MangaWithChapterCount'
 *                 total:
 *                   type: integer
 *                 limit:
 *                   type: integer
 *                   description: The maximum number of mangas returned
 *                   default: 50
 *                 offset:
 *                   type: integer
 *                   description: The offset for pagination
 *                   default: 0
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req, res) => {
    try {
        const minimal = req.query.minimal; // Only return manga ids and names
        if (minimal) {
            const mangas = await db.Mangas.findAll({
                attributes: ['id', 'title'],
                order: [['title', 'ASC']],
            });
            return res.json(mangas);
        }

        const limit = req.query.limit ? parseInt(String(req.query.limit)) : 50;
        if (isNaN(limit) || limit <= 0 || limit > 100) {
            return res.status(400).json({ error: 'Invalid limit parameter' });
        }

        const offset = req.query.offset ? parseInt(String(req.query.offset)) : 0;
        if (isNaN(offset) || offset < 0) {
            return res.status(400).json({ error: 'Invalid offset parameter' });
        }

        const sortBy = req.query.sortBy || SortableMangaAttributes[0];
        if (!SortableMangaAttributes.includes(sortBy as any)) {
            return res.status(400).json({ error: 'Invalid sort parameter' });
        }

        const sortOrder = (req.query.sortOrder || 'ASC').toString().toUpperCase();
        if (!['ASC', 'DESC'].includes(sortOrder as string)) {
            return res.status(400).json({ error: 'Invalid sort order parameter' });
        }

        let order: Order;
        if (sortBy === 'last_updated') {
            order = [
                [fn('COALESCE', col('Mangas.updated_at'), col('Mangas.created_at')), sortOrder],
            ];
        } else if (sortBy === 'title') {
            order = [[fn('COALESCE', col('Mangas.display_title'), col('Mangas.title')), sortOrder]];
        } else {
            order = [[sortBy as string, sortOrder]];
        }

        const allowedRatings = getAllowedRatings(
            (req as any).user.max_content_rating,
            (req as any).user.role === 'admin'
        );

        const whereConditions: any = {
            [Op.or]: [{ content_rating: { [Op.in]: allowedRatings } }, { content_rating: null }],
        };

        if (req.query.author) {
            const author = String(req.query.author).trim();
            if (author) {
                whereConditions.author = where(fn('LOWER', col('Mangas.author')), {
                    [Op.like]: `%${author.toLowerCase()}%`,
                });
            }
        }

        if (req.query.artist) {
            const artist = String(req.query.artist).trim();
            if (artist) {
                whereConditions.artist = where(fn('LOWER', col('Mangas.artist')), {
                    [Op.like]: `%${artist.toLowerCase()}%`,
                });
            }
        }

        if (req.query.status) {
            const status = String(req.query.status).toLowerCase();
            if (['ongoing', 'completed', 'hiatus', 'cancelled'].includes(status)) {
                whereConditions.status = status;
            } else {
                return res.status(400).json({ error: 'Invalid status parameter' });
            }
        }

        if (req.query.content_rating) {
            const contentRating = String(req.query.content_rating).toLowerCase();
            if (['safe', 'suggestive', 'erotica', 'pornographic'].includes(contentRating)) {
                whereConditions.content_rating = contentRating;
            } else {
                return res.status(400).json({ error: 'Invalid content_rating parameter' });
            }
        }

        if (req.query.language) {
            const language = String(req.query.language).trim();
            if (language) {
                whereConditions.language = where(fn('LOWER', col('Mangas.language')), {
                    [Op.like]: `%${language.toLowerCase()}%`,
                });
            }
        }

        if (req.query.nsfw !== undefined) {
            const nsfwParam = String(req.query.nsfw).toLowerCase();
            if (nsfwParam === 'true') {
                whereConditions.nsfw = true;
            } else if (nsfwParam === 'false') {
                whereConditions.nsfw = false;
            } else {
                return res.status(400).json({ error: 'Invalid nsfw parameter' });
            }
        }

        const includeConditions: any[] = [
            {
                model: db.Chapters,
                attributes: ['id'],
                required: false,
            },
        ];

        if (req.query.tags) {
            const tagNames = String(req.query.tags)
                .split(',')
                .map((tag) => tag.trim().toLowerCase())
                .filter((tag) => tag.length > 0);

            if (tagNames.length > 0) {
                includeConditions.push({
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: true,
                    through: { attributes: [] },
                    where: {
                        [Op.or]: tagNames.map((tag) =>
                            where(fn('LOWER', col('Tags.name')), { [Op.like]: `%${tag}%` })
                        ),
                    },
                });
            } else {
                includeConditions.push({
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: false,
                    through: { attributes: [] },
                });
            }
        } else {
            includeConditions.push({
                model: db.Tags,
                attributes: ['id', 'slug', 'name', 'color'],
                required: false,
                through: { attributes: [] },
            });
        }

        const total = await db.Mangas.count({
            include: includeConditions,
            where: whereConditions,
            distinct: true,
        });

        const mangas = await db.Mangas.findAll({
            attributes: {
                include: [
                    [
                        sequelize.literal(
                            `(SELECT COUNT(1) FROM "Chapters" AS ch WHERE ch.manga_id = "Mangas".id)`
                        ),
                        'chapterCount',
                    ],
                ],
            },
            include: includeConditions,
            where: whereConditions,
            order,
            group: ['Mangas.id'],
            limit,
            offset,
            subQuery: false,
        });

        res.json({
            items: mangas,
            total,
            limit,
            offset,
        });
    } catch (error) {
        logger.error('Error fetching mangas:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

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
router.get('/filters/languages', authenticate(), async (req, res) => {
    try {
        const languages = await db.Mangas.findAll({
            attributes: [[fn('DISTINCT', col('language')), 'language']],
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
router.get('/filters/authors', authenticate(), async (req, res) => {
    try {
        const authors = await db.Mangas.findAll({
            attributes: [[fn('DISTINCT', col('author')), 'author']],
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
router.get('/filters/artists', authenticate(), async (req, res) => {
    try {
        const artists = await db.Mangas.findAll({
            attributes: [[fn('DISTINCT', col('artist')), 'artist']],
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

/**
 * @openapi
 * /mangas/search:
 *   get:
 *     summary: Search mangas
 *     description: Search for mangas based on a query string.
 *     tags: [Mangas]
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         description: The search query string.
 *         schema:
 *           type: string
 *       - in: query
 *         name: author
 *         required: false
 *         description: Filter by author name (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: artist
 *         required: false
 *         description: Filter by artist name (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         required: false
 *         description: Filter by manga status.
 *         schema:
 *           type: string
 *           enum: [ongoing, completed, hiatus, cancelled]
 *       - in: query
 *         name: content_rating
 *         required: false
 *         description: Filter by content rating.
 *         schema:
 *           type: string
 *           enum: [safe, suggestive, erotica, pornographic]
 *       - in: query
 *         name: language
 *         required: false
 *         description: Filter by language (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: nsfw
 *         required: false
 *         description: Filter by NSFW status.
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: tags
 *         required: false
 *         description: Filter by tag names (comma-separated, case-insensitive).
 *         schema:
 *           type: string
 *       - in: query
 *         name: sortBy
 *         required: false
 *         description: Field to sort by.
 *         schema:
 *           type: string
 *           enum: [title, score, last_updated, chapter_count]
 *       - in: query
 *         name: sortOrder
 *         required: false
 *         description: Sort order (ascending or descending).
 *         schema:
 *           type: string
 *           enum: [ASC, DESC]
 *           default: ASC
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Maximum number of results to return.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 50
 *       - in: query
 *         name: offset
 *         required: false
 *         description: Number of results to skip (for pagination).
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/MangaWithChapterCount'
 *                 total:
 *                   type: integer
 *                   description: The total number of mangas found
 *                 limit:
 *                   type: integer
 *                   description: The maximum number of mangas returned
 *                 offset:
 *                   type: integer
 *                   description: The offset for pagination
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/search', authenticate(), async (req, res) => {
    try {
        const q = String(req.query.q || '').trim() || '';

        const limit = req.query.limit ? parseInt(String(req.query.limit)) : 50;
        if (isNaN(limit) || limit <= 0 || limit > 100) {
            return res.status(400).json({ error: 'Invalid limit parameter' });
        }

        const offset = req.query.offset ? parseInt(String(req.query.offset)) : 0;
        if (isNaN(offset) || offset < 0) {
            return res.status(400).json({ error: 'Invalid offset parameter' });
        }

        const sortBy = req.query.sortBy || (q ? 'score' : SortableMangaAttributes[0]);
        if (!['score', ...SortableMangaAttributes].includes(sortBy as any)) {
            return res.status(400).json({ error: 'Invalid sort parameter' });
        }

        const sortOrder = (req.query.sortOrder || (q && sortBy === 'score' ? 'DESC' : 'ASC'))
            .toString()
            .toUpperCase();
        if (!['ASC', 'DESC'].includes(sortOrder as string)) {
            return res.status(400).json({ error: 'Invalid sort order parameter' });
        }

        const allowedRatings = getAllowedRatings(
            (req as any).user.max_content_rating,
            (req as any).user.role === 'admin'
        );

        // Build where conditions starting with content rating and search
        const whereConditions: any = {
            [Op.or]: [{ content_rating: { [Op.in]: allowedRatings } }, { content_rating: null }],
        };

        // Add additional filters
        if (req.query.author) {
            const author = String(req.query.author).trim();
            if (author) {
                whereConditions.author = where(fn('LOWER', col('Mangas.author')), {
                    [Op.like]: `%${author.toLowerCase()}%`,
                });
            }
        }

        if (req.query.artist) {
            const artist = String(req.query.artist).trim();
            if (artist) {
                whereConditions.artist = where(fn('LOWER', col('Mangas.artist')), {
                    [Op.like]: `%${artist.toLowerCase()}%`,
                });
            }
        }

        if (req.query.status) {
            const status = String(req.query.status).toLowerCase();
            if (['ongoing', 'completed', 'hiatus', 'cancelled'].includes(status)) {
                whereConditions.status = status;
            } else {
                return res.status(400).json({ error: 'Invalid status parameter' });
            }
        }

        if (req.query.content_rating) {
            const contentRating = String(req.query.content_rating).toLowerCase();
            if (['safe', 'suggestive', 'erotica', 'pornographic'].includes(contentRating)) {
                whereConditions.content_rating = contentRating;
            } else {
                return res.status(400).json({ error: 'Invalid content_rating parameter' });
            }
        }

        if (req.query.language) {
            const language = String(req.query.language).trim();
            if (language) {
                whereConditions.language = where(fn('LOWER', col('Mangas.language')), {
                    [Op.like]: `%${language.toLowerCase()}%`,
                });
            }
        }

        if (req.query.nsfw !== undefined) {
            const nsfwParam = String(req.query.nsfw).toLowerCase();
            if (nsfwParam === 'true') {
                whereConditions.nsfw = true;
            } else if (nsfwParam === 'false') {
                whereConditions.nsfw = false;
            } else {
                return res.status(400).json({ error: 'Invalid nsfw parameter' });
            }
        }

        // Escape % and _ for LIKE
        const like = q.replace(/[%_]/g, (s) => '\\' + s);

        const ilike = (colName: string) =>
            where(fn('LOWER', col(colName)), { [Op.like]: `%${like.toLowerCase()}%` });

        const scoreExpr = q
            ? literal(`
          (CASE WHEN LOWER("Mangas"."title") LIKE '%${like.toLowerCase()}%' THEN 5 ELSE 0 END) +
          (CASE WHEN LOWER("Mangas"."display_title") LIKE '%${like.toLowerCase()}%' THEN 5 ELSE 0 END) +
          (CASE WHEN LOWER("Mangas"."alt_title") LIKE '%${like.toLowerCase()}%' THEN 4 ELSE 0 END) +
          (CASE WHEN LOWER("Tags"."name") LIKE '%${like.toLowerCase()}%' THEN 3 ELSE 0 END) +
          (CASE WHEN LOWER("Mangas"."description") LIKE '%${like.toLowerCase()}%' THEN 1 ELSE 0 END) +
          (CASE WHEN LOWER("Mangas"."artist") LIKE '%${like.toLowerCase()}%' THEN 2 ELSE 0 END) +
          (CASE WHEN LOWER("Mangas"."author") LIKE '%${like.toLowerCase()}%' THEN 2 ELSE 0 END) +
          (CASE WHEN LOWER("Chapters"."title") LIKE '%${like.toLowerCase()}%' THEN 1 ELSE 0 END)
        `)
            : literal('0');

        // Add search conditions to the where clause
        if (q) {
            whereConditions[Op.and] = whereConditions[Op.and] || [];
            whereConditions[Op.and].push({
                [Op.or]: [
                    ilike('Mangas.title'),
                    ilike('Mangas.display_title'),
                    ilike('Mangas.alt_title'),
                    ilike('Tags.name'),
                    ilike('Mangas.description'),
                    ilike('Mangas.artist'),
                    ilike('Mangas.author'),
                    ilike('Chapters.title'),
                ],
            });
        }

        // Handle tag filtering
        const includeConditions: any[] = [
            {
                model: db.Chapters,
                attributes: ['id'],
                required: false,
            },
        ];

        if (req.query.tags) {
            const tagNames = String(req.query.tags)
                .split(',')
                .map((tag) => tag.trim().toLowerCase())
                .filter((tag) => tag.length > 0);

            if (tagNames.length > 0) {
                includeConditions.push({
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: true,
                    through: { attributes: [] },
                    where: {
                        [Op.or]: tagNames.map((tag) =>
                            where(fn('LOWER', col('Tags.name')), { [Op.like]: `%${tag}%` })
                        ),
                    },
                });
            } else {
                includeConditions.push({
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: false,
                    through: { attributes: [] },
                });
            }
        } else {
            includeConditions.push({
                model: db.Tags,
                attributes: ['id', 'slug', 'name', 'color'],
                required: false,
                through: { attributes: [] },
            });
        }

        // Determine sort order
        let order: Order;
        if (sortBy === 'score' && q) {
            order = [
                [literal('score'), sortOrder],
                [fn('COALESCE', col('Mangas.display_title'), col('Mangas.title')), 'ASC'],
            ];
        } else if (sortBy === 'score' && !q) {
            // If sorting by score but no search query, fall back to title sort ordered ASC
            order = [[fn('COALESCE', col('Mangas.display_title'), col('Mangas.title')), 'ASC']];
        } else if (sortBy === 'last_updated') {
            order = [
                [fn('COALESCE', col('Mangas.updated_at'), col('Mangas.created_at')), sortOrder],
            ];
        } else if (sortBy === 'title') {
            order = [[fn('COALESCE', col('Mangas.display_title'), col('Mangas.title')), sortOrder]];
        } else {
            order = [[sortBy as string, sortOrder]];
        }

        const total = await db.Mangas.count({
            include: includeConditions,
            where: whereConditions,
            distinct: true,
        });

        const mangas = await db.Mangas.findAll({
            attributes: {
                include: [
                    [
                        sequelize.literal(
                            `(SELECT COUNT(1) FROM "Chapters" AS ch WHERE ch.manga_id = "Mangas".id)`
                        ),
                        'chapterCount',
                    ],
                    [scoreExpr, 'score'],
                ],
            },
            include: includeConditions,
            where: whereConditions,
            order,
            group: ['Mangas.id'],
            limit,
            offset,
            subQuery: false,
        });

        res.json({
            items: mangas,
            total,
            limit,
            offset,
        });
    } catch (err) {
        logger.error('Error searching mangas:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /mangas/{mangaId}:
 *   get:
 *     summary: Get manga by ID
 *     description: Retrieve a manga by its ID.
 *     tags: [Mangas]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to retrieve.
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MangaWithChapterCount'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/:mangaId', authenticate(), async (req, res) => {
    const mangaId = req.params.mangaId;

    try {
        const allowedRatings = getAllowedRatings(
            (req as any).user.max_content_rating,
            (req as any).user.role === 'admin'
        );

        const manga = await db.Mangas.findOne({
            where: {
                id: mangaId,
                [Op.or]: [
                    { content_rating: { [Op.in]: allowedRatings } },
                    { content_rating: null },
                ],
            },
            include: [
                {
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: false,
                    through: { attributes: [] },
                },
            ],
        });

        if (!manga) {
            return res.status(404).json({ error: 'Manga not found' });
        }

        const chapterCount = await db.Chapters.count({
            where: { manga_id: mangaId },
        });

        const result = { ...manga.toJSON(), chapterCount };
        return res.json(result);
    } catch (error: any) {
        logger.error('Error fetching manga:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /mangas/{mangaId}/cover:
 *   get:
 *     summary: Get manga cover image
 *     description: Retrieve the cover image for a specific manga. Can convert to JPEG using ?format=jpeg
 *     tags: [Mangas]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to retrieve the cover for.
 *         schema:
 *           type: string
 *       - in: query
 *         name: format
 *         required: false
 *         description: Convert image to specified format (e.g., jpeg)
 *         schema:
 *           type: string
 *           enum: [jpeg]
 *     responses:
 *       '200':
 *         description: Successful response with the cover image.
 *         content:
 *           image/*:
 *             schema:
 *               type: string
 *               format: binary
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/:mangaId/cover', authenticate(true), async (req, res) => {
    const mangaId = req.params.mangaId;
    const format = req.query.format as string | undefined;

    try {
        const manga = await db.Mangas.findByPk(mangaId);
        if (!manga) return res.status(404).json({ error: 'Manga not found' });
        const mangaName = manga.getDataValue('title');
        const mangaDir = path.join(DATA_PATH, mangaName);

        let coverFilePath = null;

        let entries = await fsPromises.readdir(mangaDir, {
            withFileTypes: true,
        });
        entries = entries.filter((e) => !e.name.startsWith('.'));
        const coverEntry = entries.find(
            (e) => e.isFile() && !e.name.startsWith('.') && IMAGE_RE.test(e.name)
        );
        if (coverEntry) coverFilePath = path.join(mangaDir, coverEntry.name);

        const overrideCoverPath = await CoverPathService.getMangaCoverPath(mangaId);
        if (fs.existsSync(overrideCoverPath) && fs.statSync(overrideCoverPath).isFile()) {
            coverFilePath = overrideCoverPath;
        }

        if (!coverFilePath) {
            return res.status(404).json({ error: 'Cover not found' });
        }

        if (!fs.existsSync(coverFilePath) && !fs.statSync(coverFilePath).isDirectory()) {
            return res.status(404).json({ error: 'Cover not found' });
        }

        if (format === 'jpeg') {
            const imageBuffer = await sharp(coverFilePath).jpeg().toBuffer();
            res.set('Content-Type', 'image/jpeg');
            return res.send(imageBuffer);
        }

        // Custom file sending, because express's res.sendFile sometimes fails especially with certain file names
        const fileStream = fs.createReadStream(coverFilePath);
        res.setHeader('Content-Type', guessMimeType(coverFilePath));
        fileStream.pipe(res);

        fileStream.on('error', (err) => {
            logger.error('Error reading cover file:', err);
            if (!res.headersSent) {
                res.status(500).json({ error: 'Internal Server Error' });
            } else {
                res.destroy(err);
            }
        });
    } catch (error) {
        logger.error('Error fetching manga cover:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /mangas/{mangaId}:
 *   patch:
 *     summary: Update manga by ID
 *     description: Update a manga by its ID.
 *     tags: [Mangas]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to update.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               alt_title:
 *                 type: string
 *               description:
 *                 type: string
 *               artist:
 *                 type: string
 *               author:
 *                 type: string
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array of tag names
 *               content_rating:
 *                 $ref: '#/components/schemas/ContentRating'
 *               nsfw:
 *                 type: boolean
 *               status:
 *                 $ref: '#/components/schemas/MangaStatus'
 *               language:
 *                 type: string
 *               cover:
 *                 type: string
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Manga'
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.patch(
    '/:mangaId',
    authenticate(),
    requireRole('admin'),
    [
        body('title').optional().isString().trim(),
        body('alt_title').optional().isString().trim(),
        body('description').optional().isString().trim(),
        body('artist').optional().isString().trim(),
        body('author').optional().isString().trim(),
        body('tags').optional().isArray().withMessage('Tags must be an array'),
        body('tags.*').isString().trim().withMessage('Each tag must be a string'),
        body('content_rating').optional().isIn(['safe', 'suggestive', 'erotica', 'pornographic']),
        body('nsfw').optional().isBoolean(),
        body('status').optional().isIn(['ongoing', 'completed', 'hiatus', 'cancelled']),
        body('language').optional().isString().trim(),
        body('cover').optional().isString().trim(),
    ],
    async (req: Request, res: Response) => {
        const t = await sequelize.transaction();

        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const mangaId = req.params.mangaId;
            const manga = await db.Mangas.findByPk(mangaId, { transaction: t });
            if (!manga) {
                return res.status(404).json({ error: 'Manga not found' });
            }

            const updatableFields = [
                'title',
                'alt_title',
                'description',
                'artist',
                'author',
                'content_rating',
                'nsfw',
                'status',
                'language',
                'cover',
            ];

            const updateData: Record<string, any> = {};
            for (const field of updatableFields) {
                if (req.body[field] !== undefined) {
                    const value =
                        typeof req.body[field] === 'string' && req.body[field].trim() === ''
                            ? null
                            : req.body[field];
                    if (field === 'title') {
                        updateData['display_title'] = value;
                    } else {
                        updateData[field] = value;
                    }
                }
            }

            // Handle tags separately
            const tags = req.body.tags;
            if (tags !== undefined) {
                await associateTagsWithManga(parseInt(mangaId), tags, t);
            }

            if (Object.keys(updateData).length > 0) {
                await manga.update(updateData, { transaction: t });
            }

            logger.info(
                `${(req as any).user.username} (${
                    (req as any).user.id
                }) udpated manga metadata for ${mangaId} (${
                    updateData.title || manga.getDataValue('title')
                })`
            );

            createActivity({
                level: 'info',
                name: `Updated metadata for manga ${mangaId}`,
                type: 'MetaDataUpdated',
                userId: (req as any).user.id,
            });

            await t.commit();
            return res.json(manga);
        } catch (error) {
            await t.rollback();
            logger.error('Error updating manga:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

const mangaCoverStorage = multer.diskStorage({
    destination: (_, __, cb) => cb(null, path.join(CONFIG_PATH, 'temp')),
    filename: (_, file, cb) => {
        const currentTimeName = Date.now().toString();
        const ext = path.extname(file.originalname);
        const base = path.basename(file.originalname, ext).replace(/\s+/g, '-');
        cb(null, `${base}-${currentTimeName}${ext}`);
    },
});

const mangaCoverUpload = multer({
    storage: mangaCoverStorage,
    fileFilter: (_, file, cb) => {
        const ok =
            /^(image\/jpeg|image\/png|image\/webp|image\/gif|image\/bmp|image\/svg\+xml)$/.test(
                file.mimetype
            );
        if (!ok) return cb(null, false);
        cb(null, true);
    },
    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB file size limit
    },
});

/**
 * Type guard to check if an object is a NodeJS ReadableStream
 * @param obj The object to check
 * @returns True if the object is a ReadableStream, false otherwise
 */
function isNodeReadable(obj: unknown): obj is NodeJS.ReadableStream {
    return !!obj && typeof (obj as any).pipe === 'function';
}

/**
 * @openapi
 * /mangas/{mangaId}/cover:
 *   patch:
 *     summary: Update manga cover image
 *     description: Update the cover image for a specific manga.
 *     tags: [Mangas]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to update the cover for.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               cover:
 *                 type: string
 *                 format: binary
 *                 description: The new cover image file.
 *     responses:
 *       '204':
 *         description: Cover updated successfully
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.patch(
    '/:mangaId/cover',
    authenticate(),
    requireRole('admin'),
    (req: Request, res: Response, next: express.NextFunction) => {
        const contentType = req.get('content-type') || '';
        if (contentType.includes('multipart/form-data')) {
            mangaCoverUpload.single('cover')(req, res, next);
        } else {
            next();
        }
    },
    [body('cover_url').optional().isString().trim()],
    async (req: Request, res: Response) => {
        try {
            const mangaId = req.params.mangaId;
            const fileName = req.file ? req.file.filename : null;
            const coverUrl = req.body.cover_url;

            if (!fileName && !coverUrl) {
                return res.status(400).json({ error: 'No valid cover image uploaded' });
            }

            if (fileName && coverUrl) {
                return res.status(400).json({
                    error: 'Provide either a file upload or a cover URL, not both',
                });
            }

            const manga = await db.Mangas.findByPk(mangaId);
            if (!manga) return res.status(404).json({ error: 'Manga not found' });

            if (fileName) {
                const overrideCoverPath = path.join(
                    DATA_PATH,
                    manga.getDataValue('title'),
                    `.cover.manga.${mangaId}.webp`
                );
                if (fs.existsSync(overrideCoverPath)) await fsPromises.unlink(overrideCoverPath);

                await sharp(path.join(CONFIG_PATH, 'temp', fileName))
                    .resize(MANGA_COVER_WIDTH, MANGA_COVER_HEIGHT, {
                        fit: 'cover',
                        position: 'centre',
                    })
                    .webp({ quality: SHARP_QUALITY })
                    .toFile(overrideCoverPath);

                await fsPromises.unlink(path.join(CONFIG_PATH, 'temp', fileName));

                await manga.update({
                    cover_version: (manga.getDataValue('cover_version') || 0) + 1,
                });

                res.status(204).send();
                return;
            }

            if (coverUrl) {
                let response;
                let distFilePath;
                try {
                    let url = null;
                    try {
                        url = new URL(coverUrl);
                    } catch {
                        return res.status(400).json({ error: 'Invalid URL' });
                    }
                    if (!['http:', 'https:'].includes(url.protocol)) {
                        return res.status(400).json({ error: 'Invalid URL protocol' });
                    }

                    try {
                        response = await fetch(url);
                    } catch (err) {
                        logger.debug('Fetch error for cover URL:', err);
                        return res.status(400).json({ error: 'Failed to fetch image from URL' });
                    }

                    if (!response.ok) {
                        return res.status(400).json({ error: 'Failed to fetch image from URL' });
                    }

                    const contentType = (response.headers.get('content-type') || '').toLowerCase();
                    if (!contentType || !contentType.startsWith('image/')) {
                        return res
                            .status(400)
                            .json({ error: 'URL does not point to a valid image' });
                    }

                    distFilePath = path.join(
                        CONFIG_PATH,
                        'temp',
                        `manga-cover-${Date.now().toString()}.tmp`
                    );

                    const fileStream = fs.createWriteStream(distFilePath, { flags: 'w' });

                    if (isNodeReadable(response.body)) {
                        await pipeline(response.body, fileStream);
                    } else {
                        const buffer = Buffer.from(await response.arrayBuffer());
                        await fsPromises.writeFile(distFilePath, buffer);
                    }

                    const fileTypeResult = await fileTypeFromFile(distFilePath);
                    if (!fileTypeResult || !fileTypeResult.mime.startsWith('image/')) {
                        await fsPromises.unlink(distFilePath).catch(() => {});
                        return res
                            .status(400)
                            .json({ error: 'Downloaded file is not a valid image' });
                    }

                    const outputPath = path.join(
                        DATA_PATH,
                        manga.getDataValue('title'),
                        `.cover.manga.${mangaId}.webp`
                    );

                    await sharp(distFilePath)
                        .resize(MANGA_COVER_WIDTH, MANGA_COVER_HEIGHT, {
                            fit: 'cover',
                            position: 'centre',
                        })
                        .webp({ quality: SHARP_QUALITY })
                        .toFile(outputPath);

                    await fsPromises.unlink(distFilePath).catch(() => {});

                    await manga.update({
                        cover_version: (manga.getDataValue('cover_version') || 0) + 1,
                    });

                    return res.status(204).send();
                } catch (err: any) {
                    logger.error('Error processing cover image from URL:', err);
                    if (distFilePath) {
                        await fsPromises.unlink(distFilePath).catch(() => {});
                    }
                    if (!res.headersSent) {
                        return res.status(500).json({ error: 'Internal Server Error' });
                    } else {
                        return res.destroy(err);
                    }
                }
            }
        } catch (error) {
            logger.error('Error updating manga cover:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /mangas/{mangaId}:
 *   delete:
 *     summary: Delete manga by ID
 *     description: Delete a manga by its ID.
 *     tags: [Mangas]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to delete.
 *         schema:
 *           type: string
 *     responses:
 *       '204':
 *         description: No Content
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.delete('/:mangaId', authenticate(), requireRole('admin'), async (req, res) => {
    try {
        const mangaId = req.params.mangaId;
        const manga = await db.Mangas.findByPk(mangaId);
        if (!manga) return res.status(404).json({ error: 'Manga not found' });
        const mangaTitle = manga.getDataValue('title');

        const removeFiles = req.query.removeFiles === 'true';
        const mangaPath = path.join(DATA_PATH, manga.getDataValue('title'));

        await db.Chapters.destroy({ where: { manga_id: mangaId } });
        await db.MangaTags.destroy({ where: { manga_id: mangaId } });
        await db.Mangas.destroy({ where: { id: mangaId } });

        if (removeFiles && fs.existsSync(mangaPath)) {
            fs.rmdirSync(mangaPath, { recursive: true });
        }

        logger.info(
            `${(req as any).user.username} (${
                (req as any).user.id
            }) deleted manga with ID ${mangaId} (${mangaTitle})`
        );

        createActivity({
            level: 'info',
            name: `Delete manga ${mangaId}`,
            type: 'MetaDataDeleted',
            userId: (req as any).user.id,
        });

        res.status(204).send();
    } catch (error) {
        logger.error('Error deleting manga:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /mangas/{mangaId}/chapters:
 *   get:
 *     summary: Get chapters for a manga
 *     description: Retrieve a list of chapters for a specific manga.
 *     tags: [Mangas, Chapters]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to retrieve chapters for.
 *         schema:
 *           type: string
 *       - in: query
 *         name: offset
 *         required: false
 *         description: The number of chapters to skip (for pagination).
 *         schema:
 *           type: integer
 *           default: 0
 *       - in: query
 *         name: limit
 *         required: false
 *         description: The maximum number of chapters to return.
 *         schema:
 *           type: integer
 *           default: 50
 *     responses:
 *       '200':
 *         description: A list of chapters for the specified manga.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/ChapterWithProgress'
 *                 total:
 *                   type: integer
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/:mangaId/chapters', authenticate(), async (req: Request, res: Response) => {
    try {
        const mangaId = req.params.mangaId;
        const userId = (req as any).user.id;

        const offset = Number(req.query.offset) || 0;
        const limit = Number(req.query.limit) || 50;
        if (offset < 0 || limit <= 0 || isNaN(offset) || isNaN(limit))
            return res.status(400).json({ error: 'Invalid pagination parameters' });
        if (limit > 100) return res.status(400).json({ error: 'Limit exceeds maximum allowed' });

        const total = await db.Chapters.count({ where: { manga_id: mangaId } });

        const chapters = await db.Chapters.findAll({
            where: { manga_id: mangaId },
            order: [['chapter_number', 'ASC']],
            offset,
            limit,
            include: [
                {
                    model: db.ChapterProgress,
                    where: { user_id: userId },
                    required: false,
                    attributes: ['current_page'],
                },
            ],
        });

        if (!chapters || chapters.length === 0) return res.json({ items: [], total });

        const result = chapters.map((chapter: any) => ({
            id: chapter.id,
            manga_id: chapter.manga_id,
            volume_number: chapter.volume_number,
            chapter_number: chapter.chapter_number,
            title: chapter.title,
            release_date: chapter.release_date,
            file_path: chapter.file_path,
            type: chapter.type,
            total_pages: chapter.total_pages,
            cover_version: chapter.cover_version,
            current_page: chapter.ChapterProgresses?.[0]?.current_page ?? 0,
        }));

        res.json({ items: result, total });
    } catch (error) {
        logger.error('Error fetching manga chapters:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
