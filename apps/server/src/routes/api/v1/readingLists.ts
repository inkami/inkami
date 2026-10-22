import express from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { db } from '../../../db/initDatabase.js';
import { findVisibleSeries, visibleSeriesWhere } from '../../../services/access.js';
import logger from '../../../util/logging/logger.js';
import { withBookCounts } from '../../../services/bookCounts.js';
import { ReadingListSeriesAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';

const readingListsRouter = express.Router();

readingListsRouter.use(authenticate());

/**
 * @openapi
 * /readinglists:
 *   get:
 *     summary: Get the authenticated user's reading list
 *     description: Retrieve the list of series in the authenticated user's reading list, sorted by the date they were added (most recent first).
 *     tags: [ReadingLists]
 *     responses:
 *       200:
 *         description: A list of series in the user's reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 allOf:
 *                   - $ref: '#/components/schemas/SeriesWithBookCounts'
 *                   - type: object
 *                     properties:
 *                       addedAt:
 *                         type: string
 *                         format: date-time
 *                         description: The date and time when the series was added to the reading list
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingListsRouter.get('/', async (req, res) => {
    try {
        const userId = (req as any).user.id;

        const user = await db.Users.findByPk(userId, {
            include: [
                {
                    model: db.Series,
                    through: { attributes: ['addedAt'] },
                    where: await visibleSeriesWhere((req as any).user),
                    required: false,
                    include: [
                        {
                            model: db.Tags,
                            attributes: ['id', 'slug', 'name', 'color'],
                            required: false,
                            through: { attributes: [] },
                        },
                    ],
                },
            ],
        });

        const seriesList = ((user as any)?.Series || [])
            .map((series: any) => ({
                ...series.toJSON(),
                addedAt: series.ReadingLists?.addedAt,
                ReadingLists: undefined,
            }))
            .sort(
                (a: ReadingListSeriesAttributes, b: ReadingListSeriesAttributes) =>
                    new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
            );

        res.json(await withBookCounts(seriesList));
    } catch (error) {
        logger.error('Error fetching reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /readinglists/{seriesId}:
 *   post:
 *     summary: Add a series to the user's reading list
 *     description: Add a specific series to the authenticated user's reading list.
 *     tags: [ReadingLists]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         schema:
 *           type: integer
 *         description: The ID of the series to add to the reading list
 *     responses:
 *       201:
 *         description: Series successfully added to reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 series_id:
 *                   type: string
 *                 user_id:
 *                   type: integer
 *                 addedAt:
 *                   type: string
 *                   format: date-time
 *       400:
 *         description: Invalid series ID
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Invalid series ID"
 *       401:
 *         $ref: '#/components/responses/401'
 *       409:
 *         description: Series already in reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Series already in reading list"
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingListsRouter.post('/:seriesId', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const seriesId = req.params.seriesId;

        if (!seriesId) {
            return res.status(400).json({ error: 'Invalid series ID' });
        }

        if (!(await findVisibleSeries((req as any).user, String(seriesId)))) {
            return res.status(404).json({ error: 'Series not found' });
        }

        const [entry, created] = await db.ReadingLists.findOrCreate({
            where: { user_id: userId, series_id: seriesId },
        });

        if (!created) {
            return res.status(409).json({ error: 'Series already in reading list' });
        }

        res.status(201).json(entry);
    } catch (error) {
        logger.error('Error adding to reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /readinglists/{seriesId}:
 *   delete:
 *     summary: Remove a series from the user's reading list
 *     description: Remove a specific series from the authenticated user's reading list.
 *     tags: [ReadingLists]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         schema:
 *           type: integer
 *         description: The ID of the series to remove from the reading list
 *     responses:
 *       204:
 *         description: Series successfully removed from reading list
 *       400:
 *         description: Invalid series ID
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Invalid series ID"
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         description: Series not found in reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Series not found in reading list"
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingListsRouter.delete('/:seriesId', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const seriesId = req.params.seriesId;

        if (!seriesId) {
            return res.status(400).json({ error: 'Invalid series ID' });
        }

        try {
            const deleted = await db.ReadingLists.destroy({
                where: { user_id: userId, series_id: seriesId },
            });

            if (deleted === 0) {
                return res.status(404).json({ error: 'Series not found in reading list' });
            }

            res.status(204).send();
        } catch (error) {
            console.error('Error removing from reading list:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    } catch (error) {
        logger.error('Error removing from reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default readingListsRouter;
