import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { findVisibleManga } from '../../../../services/access.js';
import { db } from '../../../../db/initDatabase.js';
import logger from '../../../../util/logging/logger.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /mangas/{mangaId}/chapters:
 *   get:
 *     summary: Get chapters for a manga
 *     description: Retrieve a list of chapters for a specific manga.
 *     tags: [Mangas, Chapters]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         description: The ID of the manga to retrieve chapters for.
 *         schema:
 *           type: string
 *       - in: query
 *         name: offset
 *         required: false
 *         description: The number of chapters to skip (for pagination).
 *         schema:
 *           type: integer
 *           default: 0
 *       - in: query
 *         name: limit
 *         required: false
 *         description: The maximum number of chapters to return.
 *         schema:
 *           type: integer
 *           default: 50
 *     responses:
 *       '200':
 *         description: A list of chapters for the specified manga.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/ChapterWithProgress'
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
        const mangaId = req.params.mangaId;
        const userId = (req as any).user.id;

        const offset = Number(req.query.offset) || 0;
        const limit = Number(req.query.limit) || 50;
        if (offset < 0 || limit <= 0 || isNaN(offset) || isNaN(limit))
            return res.status(400).json({ error: 'Invalid pagination parameters' });
        if (limit > 100) return res.status(400).json({ error: 'Limit exceeds maximum allowed' });

        if (!(await findVisibleManga((req as any).user, String(mangaId)))) {
            return res.status(404).json({ error: 'Manga not found' });
        }

        const total = await db.Chapters.count({ where: { manga_id: mangaId } });

        const chapters = await db.Chapters.findAll({
            where: { manga_id: mangaId },
            order: [['chapter_number', 'ASC']],
            offset,
            limit,
            include: [
                {
                    model: db.ChapterProgress,
                    where: { user_id: userId },
                    required: false,
                    attributes: ['current_page'],
                },
            ],
        });

        if (!chapters || chapters.length === 0) return res.json({ items: [], total });

        const result = chapters.map((chapter: any) => ({
            id: chapter.id,
            manga_id: chapter.manga_id,
            volume_number: chapter.volume_number,
            chapter_number: chapter.chapter_number,
            title: chapter.title,
            release_date: chapter.release_date,
            file_path: chapter.file_path,
            type: chapter.type,
            total_pages: chapter.total_pages,
            cover_version: chapter.cover_version,
            current_page: chapter.ChapterProgresses?.[0]?.current_page ?? 0,
        }));

        res.json({ items: result, total });
    } catch (error) {
        logger.error('Error fetching manga chapters:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
