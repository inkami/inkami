import express, { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import {
    AccessUser,
    findVisibleBook,
    findVisibleSeries,
    visibleSeriesSql,
} from '../../../services/access.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { QueryTypes } from 'sequelize';
import { db } from '../../../db/initDatabase.js';
import { sequelize } from '../../../db/sequelize.js';
import type { ContinueReadingData } from '@inkami/shared/interfaces/ContinueReadingData';

const readingRouter = express.Router();

readingRouter.use(authenticate());

/**
 * @openapi
 * /reading/next/{seriesId}:
 *   get:
 *     summary: Get next book to read
 *     description: The first book of a series, in reading order, that the user hasn't finished.
 *     tags: [Reading]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         description: The ID of the series to get the next book for
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Next book to read found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/NextBookToRead'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.get('/next/:seriesId', async (req: Request, res: Response) => {
    try {
        const seriesId = req.params.seriesId;
        const userId = (req as any).user.id;

        if (!(await findVisibleSeries((req as any).user, String(seriesId)))) {
            return res.status(404).json({ error: 'Series not found' });
        }

        const [result] = (await sequelize.query(
            `
            SELECT b.id, b.kind, b.volume_number, b.chapter_start, b.chapter_end, b.title,
                b.total_pages, COALESCE(p.page, 0) AS page
            FROM Books b
            LEFT JOIN ReadProgress p
            ON b.id = p.book_id AND p.user_id = :userId
            WHERE b.series_id = :seriesId
            ORDER BY COALESCE(p.completed, 0), b.sort_key, b.file_path
            LIMIT 1;
            `,
            {
                replacements: { seriesId, userId },
                type: QueryTypes.SELECT,
            }
        )) as any[];

        if (!result) {
            return res.status(404).json({ error: 'No books found for this series' });
        }

        const [counts] = (await sequelize.query(
            `
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN p.completed THEN 1 ELSE 0 END) AS read
            FROM Books b
            LEFT JOIN ReadProgress p
            ON b.id = p.book_id AND p.user_id = :userId
            WHERE b.series_id = :seriesId;
            `,
            {
                replacements: { seriesId, userId },
                type: QueryTypes.SELECT,
            }
        )) as any[];

        return res.json({
            nextBookId: result.id,
            page: result.page,
            totalPages: result.total_pages,
            kind: result.kind,
            volumeNumber: result.volume_number,
            chapterStart: result.chapter_start,
            chapterEnd: result.chapter_end,
            title: result.title,
            readBooks: Number(counts?.read ?? 0),
            totalBooks: Number(counts?.total ?? 0),
        });
    } catch (error) {
        logger.error('Error fetching next book to read:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /reading/progress/{bookId}:
 *   get:
 *     summary: Get book progress
 *     description: Get the reading progress for a specific book.
 *     tags: [Reading]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to retrieve progress for.
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Book progress retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ReadProgress'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.get('/progress/:bookId', async (req: Request, res: Response) => {
    try {
        const bookId = req.params.bookId;
        if (!bookId) {
            return res.status(400).json({ error: 'Invalid book ID' });
        }

        const userId = (req as any).user.id;

        if (userId === undefined || userId === null) {
            return res.status(401).json({
                error: 'User not authenticated',
            });
        }

        const progress = await db.ReadProgress.findOne({
            where: {
                book_id: bookId,
                user_id: userId,
            },
        });

        if (!progress) {
            return res.status(404).json({
                error: 'Book progress not found',
            });
        }

        return res.json(progress.toJSON());
    } catch (error) {
        logger.error('Error fetching book progress:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /reading/progress:
 *   put:
 *     summary: Update book progress
 *     description: >
 *       Update the reading progress for a specific book. Progression and completion are derived
 *       from the page unless they are sent explicitly, e.g. to mark a book as read or unread.
 *     tags: [Reading]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [bookId]
 *             properties:
 *               bookId:
 *                 type: string
 *               page:
 *                 type: integer
 *               locator:
 *                 type: string
 *                 nullable: true
 *                 description: Format specific position, like an EPUB locator.
 *               progression:
 *                 type: number
 *                 minimum: 0
 *                 maximum: 1
 *               completed:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Book progress updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/ReadProgress'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
const saveProgressHandlers = [
    [
        body('bookId').isString().withMessage('Book ID must be a string'),
        body('page').optional().isInt({ min: 0 }).withMessage('Page must be an integer'),
        body('locator')
            .optional({ nullable: true })
            .isString()
            .withMessage('Locator must be a string'),
        body('progression')
            .optional()
            .isFloat({ min: 0, max: 1 })
            .withMessage('Progression must be between 0 and 1'),
        body('completed').optional().isBoolean().withMessage('Completed must be a boolean'),
    ],
    async (req: Request, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const { bookId, locator } = req.body;
            const page: number = req.body.page ?? 0;

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: 'User not authenticated',
                });
            }

            const found = await findVisibleBook((req as any).user, String(bookId));
            if (!found) {
                return res.status(404).json({ error: 'Book not found' });
            }

            const totalPages: number = found.book.getDataValue('total_pages');
            const completed: boolean = req.body.completed ?? (totalPages > 0 && page >= totalPages);
            const progression: number =
                req.body.progression ??
                (completed ? 1 : totalPages > 0 ? Math.min(1, page / totalPages) : 0);

            const data = {
                book_id: bookId,
                user_id: userId,
                page,
                locator: locator ?? null,
                progression,
                completed,
            };
            await db.ReadProgress.upsert(data);

            return res.json({ message: 'Book progress saved successfully', data });
        } catch (error) {
            logger.error('Error saving book progress:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    },
];

readingRouter.put('/progress', ...saveProgressHandlers);
// Browsers send the progress of a closing tab with navigator.sendBeacon, which can only POST.
readingRouter.post('/progress', ...saveProgressHandlers);

async function getContinueReading(user: AccessUser): Promise<ContinueReadingData[]> {
    const userId = user.id;
    const [rows] = await sequelize.query(
        `WITH book_candidates AS (
    SELECT
        b.series_id,
        COALESCE(m.display_title, m.title) AS series_title,
        m.cover_version AS series_cover_version,
        m.content_rating AS series_content_rating,
        b.id AS book_id,
        b.title AS book_title,
        b.kind,
        b.volume_number,
        b.chapter_start,
        b.chapter_end,
        b.total_pages,
        p.page,
        p.progression,
        p.updated_at,
        ROW_NUMBER() OVER (
            PARTITION BY b.series_id
            ORDER BY
                -- unread or partially read books rank first (0), finished ones last (1)
                COALESCE(p.completed, 0),
                b.sort_key ASC,
                b.file_path ASC
        ) AS rn,
        -- last time the user read any book in this series (per-series)
        MAX(p.updated_at) OVER (PARTITION BY b.series_id) AS last_read_time,
        -- whether the series has at least one unfinished book for this user
        MAX(1 - COALESCE(p.completed, 0)) OVER (PARTITION BY b.series_id) AS has_unfinished
    FROM Books b
    JOIN Series m ON m.id = b.series_id
    LEFT JOIN ReadProgress p
        ON b.id = p.book_id
        AND p.user_id = :userId
    WHERE ${await visibleSeriesSql(user, 'm')}
)
SELECT
    series_id,
    series_title,
    series_cover_version,
    series_content_rating,
    book_id,
    book_title,
    kind,
    volume_number,
    chapter_start,
    chapter_end,
    total_pages,
    COALESCE(page, 0) AS page,
    COALESCE(progression, 0) AS progression,
    last_read_time
FROM book_candidates bc
-- exactly one candidate per series
WHERE rn = 1
-- only include seriesList that the user has at least once started reading
AND EXISTS (
    SELECT 1
    FROM ReadProgress p2
    JOIN Books b2 ON b2.id = p2.book_id
    WHERE p2.user_id = :userId
      AND b2.series_id = bc.series_id
)
-- exclude seriesList fully read
AND has_unfinished = 1
ORDER BY last_read_time DESC NULLS LAST
LIMIT :limit;`,
        {
            replacements: { userId, limit: 7 },
            type: QueryTypes.RAW,
        }
    );

    return rows as ContinueReadingData[];
}

/**
 * @openapi
 * /reading/continueReading:
 *   get:
 *     summary: Get continue reading books
 *     description: Fetch the books that the user can continue reading.
 *     tags: [Reading]
 *     responses:
 *       200:
 *         description: Successfully fetched continue reading books
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/ContinueReadingData'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.get('/continueReading', async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user.id;

        if (userId === undefined || userId === null || typeof userId !== 'number') {
            return res.status(401).json({
                error: 'User not authenticated',
            });
        }

        const continueData = await getContinueReading((req as any).user);

        return res.json(continueData);
    } catch (error) {
        logger.error('Error fetching continue reading:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default readingRouter;
