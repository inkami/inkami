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
