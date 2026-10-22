import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { findVisibleBook } from '../../../../services/access.js';
import { db } from '../../../../db/initDatabase.js';
import { Op } from 'sequelize';
import logger from '../../../../util/logging/logger.js';
import { BOOK_ORDER } from '../../../../services/bookOrder.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /books/{bookId}/readerdata:
 *   get:
 *     summary: Get book reader data
 *     description: Get all the data about a book that the a series reader might need.
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to fetch reader data for
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Book reader data found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BookReaderData'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req: Request, res: Response) => {
    try {
        const bookId = req.params.bookId;
        if (!bookId) {
            return res.status(400).json({ error: 'Invalid book ID' });
        }

        const found = await findVisibleBook((req as any).user, String(bookId));
        if (!found) {
            return res.status(404).json({ error: 'Book not found' });
        }
        const { book, series } = found;

        const nextBook = await db.Books.findOne({
            where: {
                series_id: book.getDataValue('series_id'),
                [Op.or]: [
                    { sort_key: { [Op.gt]: book.getDataValue('sort_key') } },
                    {
                        sort_key: book.getDataValue('sort_key'),
                        file_path: { [Op.gt]: book.getDataValue('file_path') },
                    },
                ],
            },
            order: BOOK_ORDER,
        });

        res.json({
            book: book.toJSON(),
            series,
            nextBookId: nextBook ? nextBook.getDataValue('id') : null,
        });
    } catch (error) {
        logger.error('Error fetching book reader data:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
