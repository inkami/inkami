import express, { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import {
    AccessUser,
    findVisibleChapter,
    findVisibleManga,
    visibleMangaSql,
} from '../../../services/access.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { QueryTypes } from 'sequelize';
import { db } from '../../../db/initDatabase.js';
import { sequelize } from '../../../db/sequelize.js';

const readingRouter = express.Router();

readingRouter.use(authenticate());

/**
 * @openapi
 * /reading/nextChapter/{mangaId}:
 *   get:
 *     summary: Get next chapter to read
 *     description: Retrieve the next chapter to read for a specific manga.
 *     tags: [Reading]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to get the next chapter for
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Next chapter to read found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 nextChapterId:
 *                   type: string
 *                 currentPage:
 *                   type: integer
 *                 totalPages:
 *                   type: integer
 *                 chapterNumber:
 *                   type: integer
 *                 readChapters:
 *                   type: integer
 *                   description: Number of chapters the user has fully read
 *                 totalChapters:
 *                   type: integer
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.get('/nextChapter/:mangaId', async (req: Request, res: Response) => {
    try {
        const mangaId = req.params.mangaId;
        const userId = (req as any).user.id;

        if (!(await findVisibleManga((req as any).user, String(mangaId)))) {
            return res.status(404).json({ error: 'Manga not found' });
        }

        const [result] = await sequelize.query(
            `
            SELECT c.id AS chapter_id, cp.current_page, c.total_pages, c.chapter_number
            FROM Chapters c
            LEFT JOIN ChapterProgress cp
            ON c.id = cp.chapter_id AND cp.user_id = :userId
            WHERE c.manga_id = :mangaId
            ORDER BY 
                CASE 
                    WHEN cp.current_page IS NULL THEN c.chapter_number  -- not started
                    WHEN cp.current_page < c.total_pages THEN c.chapter_number -- partially read
                    ELSE 9999  -- fully read
                END
            LIMIT 1;
            `,
            {
                replacements: { mangaId, userId },
                type: QueryTypes.SELECT,
            }
        );

        if (!result) {
            return res.status(404).json({ error: 'No unread chapters found for this manga' });
        }

        logger.debug('Next chapter to read query result:' + JSON.stringify(result));

        const nextChapterId = (result as any).chapter_id;
        const currentPage = (result as any).current_page;
        const totalPages = (result as any).total_pages;
        const chapterNumber = (result as any).chapter_number;

        const [counts] = await sequelize.query(
            `
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN c.total_pages > 0 AND cp.current_page >= c.total_pages THEN 1 ELSE 0 END) AS read
            FROM Chapters c
            LEFT JOIN ChapterProgress cp
            ON c.id = cp.chapter_id AND cp.user_id = :userId
            WHERE c.manga_id = :mangaId;
            `,
            {
                replacements: { mangaId, userId },
                type: QueryTypes.SELECT,
            }
        );
        const readChapters = Number((counts as any)?.read ?? 0);
        const totalChapters = Number((counts as any)?.total ?? 0);

        return res.json({
            nextChapterId,
            currentPage,
            totalPages,
            chapterNumber,
            readChapters,
            totalChapters,
        });
    } catch (error) {
        logger.error('Error fetching next chapter to read:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /reading/chapterProgress/{chapterId}:
 *   get:
 *     summary: Get chapter progress
 *     description: Get the reading progress for a specific chapter.
 *     tags: [Reading]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to retrieve progress for.
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Chapter progress retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 chapterId:
 *                   type: integer
 *                 userId:
 *                   type: integer
 *                 currentPage:
 *                   type: integer
 *                 updatedAt:
 *                   type: string
 *                   format: date-time
 *                 createdAt:
 *                   type: string
 *                   format: date-time
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.get('/chapterProgress/:chapterId', async (req: Request, res: Response) => {
    try {
        const chapterId = req.params.chapterId;
        if (!chapterId) {
            return res.status(400).json({ error: 'Invalid chapter ID' });
        }

        const userId = (req as any).user.id;

        if (userId === undefined || userId === null) {
            return res.status(401).json({
                error: 'User not authenticated',
            });
        }

        const chapterProgress = await db.ChapterProgress.findOne({
            where: {
                chapter_id: chapterId,
                user_id: userId,
            },
        });

        if (!chapterProgress) {
            return res.status(404).json({
                error: 'Chapter progress not found',
            });
        }

        return res.json(chapterProgress.toJSON());
    } catch (error) {
        logger.error('Error fetching chapter progress:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /reading/chapterProgress:
 *   put:
 *     summary: Update chapter progress
 *     description: Update the reading progress for a specific chapter.
 *     tags: [Reading]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               chapterId:
 *                 type: string
 *               currentPage:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Chapter progress updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     chapterId:
 *                       type: integer
 *                     currentPage:
 *                       type: integer
 *                     userId:
 *                       type: integer
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.put(
    '/chapterProgress',
    [
        body('chapterId').isString().withMessage('Chapter ID must be a string'),
        body('currentPage').isInt().withMessage('Current page must be an integer'),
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

            const { chapterId, currentPage } = req.body;

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: 'User not authenticated',
                });
            }

            if (!(await findVisibleChapter((req as any).user, String(chapterId)))) {
                return res.status(404).json({ error: 'Chapter not found' });
            }

            await db.ChapterProgress.upsert({
                chapter_id: chapterId,
                user_id: userId,
                current_page: currentPage,
            });

            return res.json({
                message: 'Chapter progress saved successfully',
                data: { chapterId, userId, currentPage },
            });
        } catch (error) {
            logger.error('Error saving chapter progress:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

async function getContinueReading(user: AccessUser) {
    const userId = user.id;
    const [rows] = await sequelize.query(
        `WITH chapter_candidates AS (
    SELECT
        c.manga_id,
        COALESCE(m.display_title, m.title) AS manga_title,
        m.cover_version AS manga_cover_version,
        m.content_rating AS manga_content_rating,
        c.id AS chapter_id,
        c.chapter_number,
        c.title AS chapter_title,
        cp.current_page,
        c.total_pages,
        cp.updated_at,
        ROW_NUMBER() OVER (
            PARTITION BY c.manga_id
            ORDER BY
                -- unread or partially read chapters rank first (0), fully read rank last (1)
                CASE WHEN cp.current_page IS NULL OR cp.current_page < c.total_pages THEN 0 ELSE 1 END,
                c.chapter_number ASC
        ) AS rn,
        -- last time the user read any chapter in this manga (per-manga)
        MAX(cp.updated_at) OVER (PARTITION BY c.manga_id) AS last_read_time,
        -- whether the manga has at least one unread/partially-read chapter for this user
        MAX(
            CASE WHEN cp.current_page IS NULL OR cp.current_page < c.total_pages THEN 1 ELSE 0 END
        ) OVER (PARTITION BY c.manga_id) AS has_unfinished
    FROM Chapters c
    JOIN Mangas m ON m.id = c.manga_id
    LEFT JOIN ChapterProgress cp
        ON c.id = cp.chapter_id
        AND cp.user_id = :userId
    WHERE ${await visibleMangaSql(user, 'm')}
)
SELECT
    manga_id,
    manga_title,
    manga_cover_version,
    manga_content_rating,
    chapter_id,
    chapter_number,
    chapter_title,
    COALESCE(current_page, 0) AS current_page,
    total_pages,
    last_read_time
FROM chapter_candidates cc
-- exactly one candidate per manga
WHERE rn = 1
-- only include mangas that the user has at least once started reading
AND EXISTS (
    SELECT 1
    FROM ChapterProgress cp2
    JOIN Chapters ch2 ON ch2.id = cp2.chapter_id
    WHERE cp2.user_id = :userId
      AND ch2.manga_id = cc.manga_id
)
-- exclude mangas fully read
AND has_unfinished = 1
ORDER BY last_read_time DESC NULLS LAST
LIMIT :limit;`,
        {
            replacements: { userId, limit: 7 },
            type: QueryTypes.RAW,
        }
    );

    return rows as {
        manga_id: string;
        manga_title: string;
        manga_cover_version: number;
        manga_content_rating: string | null;
        chapter_id: string;
        current_page: number;
        chapter_title: string;
        total_pages: number;
        chapter_number: number;
        last_read_time: string;
    }[];
}

/**
 * @openapi
 * /reading/continueReading:
 *   get:
 *     summary: Get continue reading chapters
 *     description: Fetch the chapters that the user can continue reading.
 *     tags: [Reading]
 *     responses:
 *       200:
 *         description: Successfully fetched continue reading chapters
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
