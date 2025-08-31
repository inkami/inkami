import express, { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { QueryTypes } from 'sequelize';
import { db } from '../../../db/initDatabase.js';
import { sequelize } from '../../../db/sequelize.js';

const readingRouter = express.Router();

readingRouter.use(authenticate());

/**
 * @openapi
 * /reading/readingState/{mangaId}:
 *   get:
 *     summary: Get reading state by manga ID
 *     description: Retrieve the reading state for a specific manga by its ID.
 *     tags: [Reading]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to retrieve the reading state for
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Reading state found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ReadingState'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.get('/readingState/:mangaId', async (req: Request, res: Response) => {
    try {
        const mangaId = parseInt(req.params.mangaId, 10);
        if (isNaN(mangaId)) {
            return res.status(400).json({
                error: 'Invalid manga ID',
            });
        }

        const userId = (req as any).user.id;

        if (userId === undefined || userId === null) {
            return res.status(401).json({
                error: 'User not authenticated',
            });
        }

        const readingState = await db.ReadingStates.findOne({
            where: {
                manga_id: mangaId,
                user_id: userId,
            },
        });

        if (!readingState) {
            return res.status(404).json({
                error: 'Reading state not found',
            });
        }

        return res.json(readingState.toJSON());
    } catch (error) {
        logger.error('Error fetching reading state:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /reading/readingState/{mangaId}:
 *   delete:
 *     summary: Delete reading state by manga ID
 *     description: Remove the reading state for a specific manga by its ID.
 *     tags: [Reading]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to delete the reading state for
 *         schema:
 *           type: integer
 *     responses:
 *       204:
 *         description: Reading state deleted
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingRouter.delete('/readingState/:mangaId', async (req: Request, res: Response) => {
    try {
        const mangaId = parseInt(req.params.mangaId, 10);
        if (isNaN(mangaId)) {
            return res.status(400).json({
                error: 'Invalid manga ID',
            });
        }

        const userId = (req as any).user.id;

        if (userId === undefined || userId === null) {
            return res.status(401).json({
                error: 'User not authenticated',
            });
        }

        const deletedCount = await db.ReadingStates.destroy({
            where: {
                manga_id: mangaId,
                user_id: userId,
            },
        });

        if (deletedCount === 0) {
            return res.status(404).json({
                error: 'Reading state not found',
            });
        }

        return res.status(204).send();
    } catch (error) {
        logger.error('Error deleting reading state:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /reading/readingState:
 *   put:
 *     summary: Update reading state
 *     description: Update the reading state for a specific manga.
 *     tags: [Reading]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               mangaId:
 *                 type: integer
 *               lastReadChapterId:
 *                 type: integer
 *                 nullable: true
 *     responses:
 *       200:
 *         description: Reading state updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Reading state updated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     mangaId:
 *                       type: integer
 *                     lastReadChapterId:
 *                       type: integer
 *                       nullable: true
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
    '/readingState',
    [
        body('mangaId').isInt().withMessage('Manga ID must be an integer'),
        body('lastReadChapterId')
            .isInt()
            .withMessage('Last read chapter ID must be an integer if provided'),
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

            const { mangaId, lastReadChapterId } = req.body;

            const userId = (req as any).user.id;

            if (userId === undefined || userId === null) {
                return res.status(401).json({
                    error: 'User not authenticated',
                });
            }

            await db.ReadingStates.upsert({
                manga_id: mangaId,
                user_id: userId,
                last_read_chapter_id: lastReadChapterId || null,
            });

            return res.json({
                message: 'Reading state saved successfully',
                data: { mangaId, userId, lastReadChapterId },
            });
        } catch (error) {
            logger.error('Error saving reading state:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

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
 *           type: integer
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
        const chapterId = parseInt(req.params.chapterId, 10);
        if (isNaN(chapterId)) {
            return res.status(400).json({
                error: 'Invalid chapter ID',
            });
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
 *                 type: integer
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
        body('chapterId').isInt().withMessage('Chapter ID must be an integer'),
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

async function getContinueReading(userId: number) {
    const [rows] = await sequelize.query(
        `SELECT 
    Chapters.id AS chapter_id,
    Chapters.total_pages AS total_pages,
    Chapters.title AS chapter_title,
    Chapters.chapter_number AS chapter_number,
    COALESCE(ChapterProgress.current_page, 0) AS current_page
FROM ReadingStates
LEFT JOIN ChapterProgress
    ON ReadingStates.last_read_chapter_id = ChapterProgress.chapter_id
   AND ReadingStates.user_id = ChapterProgress.user_id
JOIN Chapters
    ON ReadingStates.last_read_chapter_id = Chapters.id
WHERE ReadingStates.user_id = :userId
ORDER BY ReadingStates.updated_at DESC
LIMIT 6;`,
        {
            replacements: { userId },
            type: QueryTypes.RAW,
        }
    );

    return rows as {
        chapter_id: number;
        total_pages: number;
        chapter_title: string;
        chapter_number: number;
        current_page: number;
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

        const continueData = await getContinueReading(userId);

        return res.json(continueData);
    } catch (error) {
        logger.error('Error fetching continue reading:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default readingRouter;
