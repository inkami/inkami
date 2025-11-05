import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import cache from '../../../../util/cache.js';
import { db } from '../../../../db/initDatabase.js';
import logger from '../../../../util/logging/logger.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import path from 'path';
import { dataPath } from '../../../../util/paths.js';
import { ChapterType } from '../../../../../common/interfaces/ChapterAttributes.js';
import fs from 'fs';
import { createActivity } from '../../../../services/activities.js';
import { indexManga } from '../../../../services/meiliIndex.js';
import { body, validationResult } from 'express-validator';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /chapters/{chapterId}:
 *   get:
 *     summary: Get chapter by ID
 *     description: Retrieve a specific chapter by its ID.
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to retrieve
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Chapter found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Chapter'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req: Request, res: Response) => {
    try {
        if (!req.params.chapterId) {
            return res.status(400).json({ error: 'Chapter ID is required' });
        }

        const chapterId = parseInt(req.params.chapterId, 10);
        if (isNaN(chapterId)) {
            return res.status(400).json({ error: 'Invalid chapter ID' });
        }

        const cacheKey = `chapter:${chapterId}`;
        if (cache.has(cacheKey)) return res.json(cache.get(cacheKey));

        const chapter = await db.Chapters.findByPk(chapterId);
        if (!chapter) {
            return res.status(404).json({ error: 'Chapter not found' });
        }

        cache.set(cacheKey, chapter);
        res.json(chapter);
    } catch (error) {
        logger.error('Error fetching chapter:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /chapters/{chapterId}:
 *   patch:
 *     summary: Update chapter by ID
 *     description: Update fields of a chapter. Requires admin role.
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: ID of the chapter to update
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               volume_number:
 *                 type: integer
 *                 nullable: true
 *                 example: 1
 *
 *               chapter_number:
 *                 type: number
 *                 nullable: true
 *                 example: 1
 *               title:
 *                 type: string
 *                 example: "Chapter Title"
 *                 nullable: true
 *                 description: Title of the chapter
 *               release_date:
 *                 type: string
 *                 format: date-time
 *                 nullable: true
 *             example:
 *               volume_number: 1
 *               chapter_number: 2
 *               title: "Chapter Title"
 *               release_date: "2023-01-01T00:00:00Z"
 *     responses:
 *       200:
 *         description: Chapter updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Chapter'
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
        body('volume_number')
            .optional({ nullable: true })
            .isNumeric()
            .withMessage('Volume number must be a number'),
        body('chapter_number')
            .optional()
            .isNumeric()
            .withMessage('Chapter number must be a number'),
        body('title').optional({ nullable: true }).isString().withMessage('Title must be a string'),
        body('release_date')
            .optional({ nullable: true })
            .isISO8601()
            .toDate()
            .withMessage('Release date must be a valid date'),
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

            if (!req.body) {
                return res.status(400).json({ error: 'Request body is required' });
            }

            const chapterId = parseInt(req.params.chapterId, 10);
            if (isNaN(chapterId)) {
                return res.status(400).json({ error: 'Invalid chapter ID' });
            }

            const chapter = await db.Chapters.findByPk(chapterId);
            if (!chapter) {
                return res.status(404).json({ error: 'Chapter not found' });
            }

            const updatableFields = ['volume_number', 'chapter_number', 'title', 'release_date'];
            const updateData: Record<string, any> = {};
            for (const field of updatableFields) {
                if (req.body[field] !== undefined) {
                    updateData[field] = req.body[field];
                }
            }

            if (Object.keys(updateData).length === 0) {
                return res.status(400).json({ error: 'No valid fields provided for update' });
            }

            await chapter.update(updateData);

            cache.del(`chapter:${chapterId}`);

            logger.info(
                `Chapter ${chapterId} updated by user ${(req as any).user.username} (${(req as any).user.id})`
            );
            res.json(chapter);
        } catch (error) {
            logger.error('Error updating chapter:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /chapters/{chapterId}:
 *   delete:
 *     summary: Delete chapter by ID
 *     description: Delete a specific chapter by its ID. Optionally, delete the associated files from disk.
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to delete
 *         schema:
 *           type: integer
 *       - in: query
 *         name: removeFiles
 *         required: false
 *         description: Whether to delete the chapter files from disk (default is false)
 *         schema:
 *           type: boolean
 *     responses:
 *       204:
 *         description: Chapter deleted successfully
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
router.delete('/', authenticate(), requireRole('admin'), async (req: Request, res: Response) => {
    try {
        if (!req.params.chapterId) {
            return res.status(400).json({ error: 'Chapter ID is required' });
        }

        const chapterId = parseInt(req.params.chapterId, 10);
        if (isNaN(chapterId)) {
            return res.status(400).json({ error: 'Invalid chapter ID' });
        }

        const chapter = await db.Chapters.findByPk(chapterId);
        if (!chapter) {
            return res.status(404).json({ error: 'Chapter not found' });
        }

        const mangaId = chapter.getDataValue('manga_id');

        const removeFiles = req.query.removeFiles === 'true';
        const chapterPath = path.join(dataPath, chapter.getDataValue('file_path'));

        await chapter.destroy();

        if (removeFiles && fs.existsSync(chapterPath)) {
            const chapterType: ChapterType = chapter.getDataValue('type');

            if (chapterType === 'folder') fs.rmdirSync(chapterPath, { recursive: true });
            else fs.unlinkSync(chapterPath);
        }

        cache.del(`chapter:${chapterId}`);

        logger.info(
            `Chapter ${chapterId} deleted by user ${(req as any).user.username} (${(req as any).user.id}). Files removed: ${removeFiles}`
        );

        await indexManga(mangaId);

        createActivity({
            level: 'warning',
            name: `Deleted chapter ${chapterId}`,
            overview: removeFiles ? 'Chapter and files deleted' : 'Chapter deleted, files kept',
            type: 'DeletedChapter',
            userId: (req as any).user.id,
        });

        res.status(204).send();
    } catch (error) {
        logger.error('Error deleting chapter:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
