import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { findVisibleSeries } from '../../../../services/access.js';
import { db } from '../../../../db/initDatabase.js';
import logger from '../../../../util/logging/logger.js';
import { BOOK_ORDER } from '../../../../services/bookOrder.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /series/{seriesId}/books:
 *   get:
 *     summary: Get books for a series
 *     description: Retrieve the books of a series in reading order.
 *     tags: [Series, Books]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         description: The ID of the series to retrieve books for.
 *         schema:
 *           type: string
 *       - in: query
 *         name: offset
 *         required: false
 *         description: The number of books to skip (for pagination).
 *         schema:
 *           type: integer
 *           default: 0
 *       - in: query
 *         name: limit
 *         required: false
 *         description: The maximum number of books to return.
 *         schema:
 *           type: integer
 *           default: 50
 *     responses:
 *       '200':
 *         description: A list of books for the specified series.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/BookWithProgress'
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
router.get('/', authenticate(), async (req: Request, res: Response) => {
    try {
        const seriesId = req.params.seriesId;
        const userId = (req as any).user.id;

        const offset = Number(req.query.offset) || 0;
        const limit = Number(req.query.limit) || 50;
        if (offset < 0 || limit <= 0 || isNaN(offset) || isNaN(limit))
            return res.status(400).json({ error: 'Invalid pagination parameters' });
        if (limit > 100) return res.status(400).json({ error: 'Limit exceeds maximum allowed' });

        if (!(await findVisibleSeries((req as any).user, String(seriesId)))) {
            return res.status(404).json({ error: 'Series not found' });
        }

        const total = await db.Books.count({ where: { series_id: seriesId } });

        const books = await db.Books.findAll({
            where: { series_id: seriesId },
            order: BOOK_ORDER,
            offset,
            limit,
            include: [
                {
                    model: db.ReadProgress,
                    where: { user_id: userId },
                    required: false,
                    attributes: ['page', 'progression', 'completed'],
                },
            ],
        });

        const result = books.map((book: any) => {
            const { ReadProgresses, ...data } = book.get({ plain: true });
            const progress = ReadProgresses?.[0];
            return {
                ...data,
                page: progress?.page ?? 0,
                progression: progress?.progression ?? 0,
                completed: progress?.completed ?? false,
            };
        });

        res.json({ items: result, total });
    } catch (error) {
        logger.error('Error fetching series books:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
