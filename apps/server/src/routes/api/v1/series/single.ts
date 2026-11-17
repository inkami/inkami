import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { findVisibleSeries } from '../../../../services/access.js';
import { deleteSeries, resolveSeriesPath } from '../../../../services/shelves.js';
import { db } from '../../../../db/initDatabase.js';
import logger from '../../../../util/logging/logger.js';
import { createActivity } from '../../../../services/activities.js';
import { associateTagsWithSeries } from '../../../../util/tagManagement.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import { body, validationResult } from 'express-validator';
import { sequelize } from '../../../../db/sequelize.js';
import fs from 'fs';
import { getBookCounts } from '../../../../services/bookCounts.js';
import {
    defaultReadingDirection,
    SeriesExternalIdFields,
    SeriesTypes,
} from '@inkami/shared/interfaces/SeriesAttributes';
import { indexSeries } from '../../../../services/meiliIndex.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /series/{seriesId}:
 *   get:
 *     summary: Get series by ID
 *     description: Retrieve a series by its ID.
 *     tags: [Series]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         description: The ID of the series to retrieve.
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SeriesWithBookCounts'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req: Request<{ seriesId: string }>, res: Response) => {
    const seriesId = req.params.seriesId;

    if (!seriesId) {
        return res.status(400).json({ error: 'Series ID is required' });
    }

    try {
        const series = await findVisibleSeries((req as any).user, String(seriesId), {
            include: [
                {
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: false,
                    through: { attributes: [] },
                },
            ],
        });

        if (!series) {
            return res.status(404).json({ error: 'Series not found' });
        }

        const counts = (await getBookCounts([String(seriesId)])).get(String(seriesId));
        const result = { ...series.toJSON(), ...counts };
        return res.json(result);
    } catch (error: any) {
        logger.error('Error fetching series:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /series/{seriesId}:
 *   patch:
 *     summary: Update series by ID
 *     description: Update a series by its ID.
 *     tags: [Series]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         description: The ID of the series to update.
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
 *                 $ref: '#/components/schemas/SeriesStatus'
 *               type:
 *                 $ref: '#/components/schemas/SeriesType'
 *               language:
 *                 type: string
 *               cover:
 *                 type: string
 *               mangabaka_id:
 *                 type: string
 *                 nullable: true
 *               mangadex_id:
 *                 type: string
 *                 nullable: true
 *               anilist_id:
 *                 type: string
 *                 nullable: true
 *               mal_id:
 *                 type: string
 *                 nullable: true
 *               mangaupdates_id:
 *                 type: string
 *                 nullable: true
 *               kitsu_id:
 *                 type: string
 *                 nullable: true
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Series'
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
        body('type').optional({ nullable: true }).isIn(SeriesTypes),
        body('language').optional().isString().trim(),
        body('cover').optional().isString().trim(),
        ...SeriesExternalIdFields.map((field) =>
            body(field).optional({ nullable: true }).isString().trim()
        ),
    ],
    async (req: Request<{ seriesId: string }>, res: Response) => {
        const t = await sequelize.transaction();

        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const seriesId = req.params.seriesId;
            const series = await db.Series.findByPk(seriesId, { transaction: t });
            if (!series) {
                return res.status(404).json({ error: 'Series not found' });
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
                'type',
                'language',
                'cover',
                ...SeriesExternalIdFields,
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

            // A new type brings its usual reading direction with it.
            if ('type' in updateData && updateData.type !== series.getDataValue('type')) {
                updateData.reading_direction = defaultReadingDirection(updateData.type);
            }

            // Handle tags separately
            const tags = req.body.tags;
            if (tags !== undefined) {
                await associateTagsWithSeries(seriesId, tags, t);
            }

            if (Object.keys(updateData).length > 0) {
                await series.update(updateData, { transaction: t });
            }

            logger.info(
                `${(req as any).user.username} (${
                    (req as any).user.id
                }) udpated series metadata for ${seriesId} (${
                    updateData.title || series.getDataValue('title')
                })`
            );

            await indexSeries(seriesId);

            createActivity({
                level: 'info',
                name: `Updated metadata for series ${seriesId}`,
                type: 'MetaDataUpdated',
                userId: (req as any).user.id,
            });

            await t.commit();
            return res.json(series);
        } catch (error) {
            await t.rollback();
            logger.error('Error updating series:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /series/{seriesId}:
 *   delete:
 *     summary: Delete series by ID
 *     description: Delete a series by its ID.
 *     tags: [Series]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         description: The ID of the series to delete.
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
router.delete(
    '/',
    authenticate(),
    requireRole('admin'),
    async (req: Request<{ seriesId: string }>, res: Response) => {
        try {
            const seriesId = req.params.seriesId;
            const series = await db.Series.findByPk(seriesId);
            if (!series) return res.status(404).json({ error: 'Series not found' });
            const seriesTitle = series.getDataValue('title');

            const removeFiles = req.query.removeFiles === 'true';
            const seriesPath = await resolveSeriesPath(series.get({ plain: true }));

            await deleteSeries([String(seriesId)]);

            if (removeFiles && fs.existsSync(seriesPath)) {
                fs.rmdirSync(seriesPath, { recursive: true });
            }

            logger.info(
                `${(req as any).user.username} (${
                    (req as any).user.id
                }) deleted series with ID ${seriesId} (${seriesTitle})`
            );

            createActivity({
                level: 'info',
                name: `Delete series ${seriesId}`,
                type: 'MetaDataDeleted',
                userId: (req as any).user.id,
            });

            res.status(204).send();
        } catch (error) {
            logger.error('Error deleting series:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

export default router;
