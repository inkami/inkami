import express, { Request, Response } from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { db } from '../../../../db/initDatabase.js';
import { Op } from 'sequelize';
import logger from '../../../../util/logging/logger.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /chapters/{chapterId}/readerdata:
 *   get:
 *     summary: Get chapter reader data
 *     description: Get all the data about a chapter that the a manga reader might need.
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to fetch reader data for
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Chapter reader data found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ChapterReaderData'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req: Request, res: Response) => {
    try {
        const chapterId = parseInt(req.params.chapterId, 10);
        if (isNaN(chapterId)) {
            return res.status(400).json({ error: 'Invalid chapter ID' });
        }

        const chapter = await db.Chapters.findByPk(chapterId, {
            include: [{ model: db.Mangas }],
        });

        if (!chapter) {
            return res.status(404).json({ error: 'Chapter not found' });
        }

        const nextChapter = await db.Chapters.findOne({
            where: {
                manga_id: chapter.getDataValue('manga_id'),
                chapter_number: {
                    [Op.gt]: chapter.getDataValue('chapter_number'),
                },
            },
            order: [['chapter_number', 'ASC']],
        });

        const manga = chapter.get('Manga');
        const chapterData = chapter.toJSON();
        delete chapterData.Manga;

        res.json({
            chapter: chapterData,
            manga,
            nextChapterId: nextChapter ? nextChapter.getDataValue('id') : null,
        });
    } catch (error) {
        logger.error('Error fetching chapter reader data:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
