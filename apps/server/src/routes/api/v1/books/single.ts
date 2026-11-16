import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import cache from '../../../../util/cache.js';
import { db } from '../../../../db/initDatabase.js';
import logger from '../../../../util/logging/logger.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import { findVisibleBook } from '../../../../services/access.js';
import { resolveBookPath } from '../../../../services/shelves.js';
import { BookFormat, BookKinds } from '@inkami/shared/interfaces/BookAttributes';
import { computeSortKey } from '../../../../services/bookOrder.js';
import fs from 'fs';
import { createActivity } from '../../../../services/activities.js';
import { indexSeries } from '../../../../services/meiliIndex.js';
import { body, validationResult } from 'express-validator';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /books/{bookId}:
 *   get:
 *     summary: Get book by ID
 *     description: Retrieve a specific book by its ID.
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to retrieve
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Book found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Book'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req: Request<{ bookId: string }>, res: Response) => {
    try {
        if (!req.params.bookId) {
            return res.status(400).json({ error: 'Book ID is required' });
        }

        const bookId = req.params.bookId;
        if (!bookId) {
            return res.status(400).json({ error: 'Invalid book ID' });
        }

        const found = await findVisibleBook((req as any).user, String(bookId));
        if (!found) {
            return res.status(404).json({ error: 'Book not found' });
        }

        res.json(found.book);
    } catch (error) {
        logger.error('Error fetching book:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /books/{bookId}:
 *   patch:
 *     summary: Update book by ID
 *     description: Update fields of a book. Requires admin role.
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: ID of the book to update
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               kind:
 *                 type: string
 *                 enum: [chapter, volume, oneshot, special]
 *               volume_number:
 *                 type: number
 *                 nullable: true
 *                 example: 1
 *               chapter_start:
 *                 type: number
 *                 nullable: true
 *                 example: 1
 *               chapter_end:
 *                 type: number
 *                 nullable: true
 *                 example: 1
 *               title:
 *                 type: string
 *                 example: "Chapter Title"
 *                 nullable: true
 *                 description: Title of the book
 *               release_date:
 *                 type: string
 *                 format: date-time
 *                 nullable: true
 *             example:
 *               kind: chapter
 *               volume_number: 1
 *               chapter_start: 2
 *               chapter_end: 2
 *               title: "Chapter Title"
 *               release_date: "2023-01-01T00:00:00Z"
 *     responses:
 *       200:
 *         description: Book updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Book'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.patch(
    '/',
    authenticate(),
    requireRole('admin'),
    [
        body('kind').optional().isIn(BookKinds).withMessage('Invalid book kind'),
        body('volume_number')
            .optional({ nullable: true })
            .isNumeric()
            .withMessage('Volume number must be a number'),
        body('chapter_start')
            .optional({ nullable: true })
            .isNumeric()
            .withMessage('Chapter start must be a number'),
        body('chapter_end')
            .optional({ nullable: true })
            .isNumeric()
            .withMessage('Chapter end must be a number'),
        body('title').optional({ nullable: true }).isString().withMessage('Title must be a string'),
        body('release_date')
            .optional({ nullable: true })
            .isISO8601()
            .toDate()
            .withMessage('Release date must be a valid date'),
    ],
    async (req: Request<{ bookId: string }>, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            if (!req.body) {
                return res.status(400).json({ error: 'Request body is required' });
            }

            const bookId = req.params.bookId;
            if (!bookId) {
                return res.status(400).json({ error: 'Invalid book ID' });
            }

            const book = await db.Books.findByPk(bookId);
            if (!book) {
                return res.status(404).json({ error: 'Book not found' });
            }

            const updatableFields = [
                'kind',
                'volume_number',
                'chapter_start',
                'chapter_end',
                'title',
                'release_date',
            ];
            const updateData: Record<string, any> = {};
            for (const field of updatableFields) {
                if (req.body[field] !== undefined) {
                    updateData[field] = req.body[field];
                }
            }

            if (Object.keys(updateData).length === 0) {
                return res.status(400).json({ error: 'No valid fields provided for update' });
            }

            if ('chapter_start' in updateData && !('chapter_end' in updateData)) {
                updateData.chapter_end = updateData.chapter_start;
            }
            const numbers = { ...book.get({ plain: true }), ...updateData };
            updateData.sort_key = computeSortKey(numbers);

            await book.update(updateData);

            cache.del(`book:${bookId}`);

            logger.info(
                `Book ${bookId} updated by user ${(req as any).user.username} (${(req as any).user.id})`
            );
            res.json(book);
        } catch (error) {
            logger.error('Error updating book:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /books/{bookId}:
 *   delete:
 *     summary: Delete book by ID
 *     description: Delete a specific book by its ID. Optionally, delete the associated files from disk.
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to delete
 *         schema:
 *           type: integer
 *       - in: query
 *         name: removeFiles
 *         required: false
 *         description: Whether to delete the book files from disk (default is false)
 *         schema:
 *           type: boolean
 *     responses:
 *       204:
 *         description: Book deleted successfully
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.delete(
    '/',
    authenticate(),
    requireRole('admin'),
    async (req: Request<{ bookId: string }>, res: Response) => {
        try {
            if (!req.params.bookId) {
                return res.status(400).json({ error: 'Book ID is required' });
            }

            const bookId = req.params.bookId;
            if (!bookId) {
                return res.status(400).json({ error: 'Invalid book ID' });
            }

            const book = await db.Books.findByPk(bookId);
            if (!book) {
                return res.status(404).json({ error: 'Book not found' });
            }

            const seriesId = book.getDataValue('series_id');

            const removeFiles = req.query.removeFiles === 'true';
            const bookPath = await resolveBookPath(book.get({ plain: true }));

            await book.destroy();

            if (removeFiles && fs.existsSync(bookPath)) {
                const bookFormat: BookFormat = book.getDataValue('format');

                if (bookFormat === 'folder') fs.rmdirSync(bookPath, { recursive: true });
                else fs.unlinkSync(bookPath);
            }

            cache.del(`book:${bookId}`);

            logger.info(
                `Book ${bookId} deleted by user ${(req as any).user.username} (${(req as any).user.id}). Files removed: ${removeFiles}`
            );

            await indexSeries(seriesId);

            createActivity({
                level: 'warning',
                name: `Deleted book ${bookId}`,
                overview: removeFiles ? 'Book and files deleted' : 'Book deleted, files kept',
                type: 'DeletedBook',
                userId: (req as any).user.id,
            });

            res.status(204).send();
        } catch (error) {
            logger.error('Error deleting book:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

export default router;
