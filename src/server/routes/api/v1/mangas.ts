import express, { Request, Response } from 'express';
import logger from '../../../util/logging/logger.js';
import { col, fn, literal, Op, Order, where } from 'sequelize';
import { body, validationResult } from 'express-validator';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../features/activities.js';
import { getAllowedRatings } from '../../../util/allowedRatings.js';
import path from 'path';
import { DATA_PATH } from '../../../util/env.js';
import { findCoverPath } from '../../../util/findCoverPath.js';
import fs from 'fs';
import { SortableMangaAttributes } from '../../../../common/interfaces/MangaAttributes.js';
import { associateTagsWithManga } from '../../../util/tagManagement.js';
import { sequelize } from '../../../db/sequelize.js';

const router = express.Router();

router.use(authenticate());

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
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/MangaWithChapterCount'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/', async (req, res) => {
    try {
        const minimal = req.query.minimal; // Only return manga ids and names
        if (minimal) {
            const mangas = await db.Mangas.findAll({
                attributes: ['id', 'title'],
                order: [['title', 'ASC']],
            });
            return res.json(mangas);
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
        const mangas = await db.Mangas.findAll({
            attributes: {
                include: [[fn('COUNT', col('Chapters.id')), 'chapterCount']],
            },
            include: [
                {
                    model: db.Chapters,
                    attributes: [],
                    required: false,
                },
                {
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: false,
                    through: { attributes: [] },
                },
            ],
            where: {
                [Op.or]: [
                    { content_rating: { [Op.in]: allowedRatings } },
                    { content_rating: null },
                ],
            },
            order,
            group: ['Mangas.id', 'Tags.id'],
        });

        res.json(mangas);
    } catch (error) {
        logger.error('Error fetching mangas:', error);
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
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/MangaWithChapterCount'
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/search', async (req, res) => {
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

        const allowedRatings = getAllowedRatings(
            (req as any).user.max_content_rating,
            (req as any).user.role === 'admin'
        );

        // Escape % and _ for LIKE
        const like = q.replace(/[%_]/g, (s) => '\\' + s);

        const ilike = (colName: string) =>
            where(fn('LOWER', col(colName)), { [Op.like]: `%${like.toLowerCase()}%` });

        const scoreExpr = literal(`
      (CASE WHEN LOWER("Mangas"."title") LIKE '%${like.toLowerCase()}%' THEN 5 ELSE 0 END) +
      (CASE WHEN LOWER("Mangas"."display_title") LIKE '%${like.toLowerCase()}%' THEN 5 ELSE 0 END) +
      (CASE WHEN LOWER("Mangas"."alt_title") LIKE '%${like.toLowerCase()}%' THEN 4 ELSE 0 END) +
      (CASE WHEN LOWER("Tags"."name") LIKE '%${like.toLowerCase()}%' THEN 3 ELSE 0 END) +
      (CASE WHEN LOWER("Mangas"."description") LIKE '%${like.toLowerCase()}%' THEN 1 ELSE 0 END) +
      (CASE WHEN LOWER("Mangas"."artist") LIKE '%${like.toLowerCase()}%' THEN 2 ELSE 0 END) +
      (CASE WHEN LOWER("Mangas"."author") LIKE '%${like.toLowerCase()}%' THEN 2 ELSE 0 END) +
      (CASE WHEN LOWER("Chapters"."title") LIKE '%${like.toLowerCase()}%' THEN 1 ELSE 0 END)
    `);

        const mangas = await db.Mangas.findAll({
            subQuery: false,
            attributes: {
                include: [
                    [fn('COUNT', col('Chapters.id')), 'chapterCount'],
                    [scoreExpr, 'score'],
                ],
            },
            include: [
                { model: db.Chapters, attributes: [], required: false, duplicating: false },
                {
                    model: db.Tags,
                    attributes: [],
                    required: false,
                    duplicating: false,
                    through: { attributes: [] },
                },
            ],
            where: {
                [Op.and]: [
                    {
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
                    },
                ],
                [Op.or]: [
                    { content_rating: { [Op.in]: allowedRatings } },
                    { content_rating: null },
                ],
            },
            group: ['Mangas.id', 'Tags.id'],
            order: [
                [literal('score'), 'DESC'],
                [fn('COALESCE', col('Mangas.display_title'), col('Mangas.title')), 'ASC'],
            ],
            limit,
            offset,
        });

        res.json(mangas);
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
router.get('/:mangaId', async (req, res) => {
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
 *     description: Retrieve the cover image for a specific manga.
 *     tags: [Mangas]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to retrieve the cover for.
 *         schema:
 *           type: string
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
router.get('/:mangaId/cover', async (req, res) => {
    const mangaId = req.params.mangaId;

    try {
        const manga = await db.Mangas.findByPk(mangaId);
        if (!manga) return res.status(404).json({ error: 'Manga not found' });

        const basePath = path.join(
            DATA_PATH,
            path.dirname(manga.getDataValue('title')),
            `.cover.manga.${mangaId}`
        );

        const overrideCoverPath = findCoverPath(basePath);

        if (overrideCoverPath && fs.existsSync(overrideCoverPath)) {
            return res.sendFile(overrideCoverPath, { root: '.' }, (err) => {
                if (err) {
                    logger.error('Error sending override cover file:', err);
                    if (!res.headersSent) {
                        res.status(500).json({ error: 'Internal Server Error' });
                    }
                }
            });
        }

        const coverPath = manga.getDataValue('cover');
        if (!coverPath) return res.status(404).json({ error: 'Cover not found' });

        const fullCoverPath = path.join(DATA_PATH, coverPath);

        if (!fs.existsSync(fullCoverPath)) {
            logger.warn(`Cover file for manga ${mangaId} not found at full path: ${fullCoverPath}`);
            return res.status(404).json({ error: 'Cover not found' });
        }

        res.sendFile(
            fullCoverPath,
            {
                root: path.isAbsolute(fullCoverPath) ? undefined : '.',
            },
            (err) => {
                if (err) {
                    logger.error('Error sending cover file:', err);
                    if (!res.headersSent) {
                        res.status(500).json({ error: 'Internal Server Error' });
                    }
                }
            }
        );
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
router.delete('/:mangaId', requireRole('admin'), async (req, res) => {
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
router.get('/:mangaId/chapters', async (req: Request, res: Response) => {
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
            current_page: chapter.ChapterProgresses?.[0]?.current_page ?? 0,
        }));

        res.json({ items: result, total });
    } catch (error) {
        logger.error('Error fetching manga chapters:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
