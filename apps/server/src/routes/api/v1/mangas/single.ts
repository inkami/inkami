import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { findVisibleManga } from '../../../../services/access.js';
import { deleteMangas, resolveMangaPath } from '../../../../services/shelves.js';
import { db } from '../../../../db/initDatabase.js';
import logger from '../../../../util/logging/logger.js';
import { createActivity } from '../../../../services/activities.js';
import { associateTagsWithManga } from '../../../../util/tagManagement.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import { body, validationResult } from 'express-validator';
import { sequelize } from '../../../../db/sequelize.js';
import fs from 'fs';
import { Op } from 'sequelize';
import { findVolumesOnlyMangaIds } from '../../../../services/volumesOnly.js';
import { indexManga } from '../../../../services/meiliIndex.js';

const router = express.Router({ mergeParams: true });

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
router.get('/', authenticate(), async (req, res) => {
    const mangaId = req.params.mangaId;

    if (!mangaId) {
        return res.status(400).json({ error: 'Manga ID is required' });
    }

    try {
        const manga = await findVisibleManga((req as any).user, String(mangaId), {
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
        const volumesOnly = (await findVolumesOnlyMangaIds([String(mangaId)])).has(String(mangaId));

        const volumeCount = await db.Chapters.count({
            where: { manga_id: mangaId, volume_number: { [Op.ne]: null } },
            distinct: true,
            col: 'volume_number',
        });

        const result = { ...manga.toJSON(), chapterCount, volumeCount, volumesOnly };
        return res.json(result);
    } catch (error: any) {
        logger.error('Error fetching manga:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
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
    '/',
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
                await associateTagsWithManga(mangaId, tags, t);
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

            await indexManga(mangaId);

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
router.delete('/', authenticate(), requireRole('admin'), async (req, res) => {
    try {
        const mangaId = req.params.mangaId;
        const manga = await db.Mangas.findByPk(mangaId);
        if (!manga) return res.status(404).json({ error: 'Manga not found' });
        const mangaTitle = manga.getDataValue('title');

        const removeFiles = req.query.removeFiles === 'true';
        const mangaPath = await resolveMangaPath(manga.get({ plain: true }));

        await deleteMangas([String(mangaId)]);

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

export default router;
