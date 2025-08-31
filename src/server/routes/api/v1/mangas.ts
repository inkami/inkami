import express, { Request, Response } from 'express';
import logger from '../../../util/logging/logger.js';
import { col, fn } from 'sequelize';
import { body, validationResult } from 'express-validator';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import cache from '../../../util/cache.js';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../features/activities.js';

const router = express.Router();

router.use(authenticate());

router.get('/', async (req, res) => {
    try {
        const cacheKey = 'mangas_list';
        const cachedData = cache.get(cacheKey);
        if (cachedData) return res.json(cachedData);

        const mangas = await db.Mangas.findAll({
            attributes: {
                include: [[fn('COUNT', col('Chapters.id')), 'chapterCount']],
            },
            include: [
                {
                    model: db.Chapters,
                    attributes: [],
                },
            ],
            group: ['Mangas.id'],
        });

        cache.set(cacheKey, mangas);
        res.json(mangas);
    } catch (error) {
        logger.error('Error fetching mangas:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/:mangaId', async (req, res) => {
    try {
        const mangaId = req.params.mangaId;
        const cacheKey = `manga:${mangaId}`;

        const cachedData = cache.get(cacheKey);
        if (cachedData) return res.json(cachedData);

        const manga = await db.Mangas.findByPk(mangaId);
        if (!manga) {
            return res.status(404).json({ error: 'Manga not found' });
        }

        const chapterCount = await db.Chapters.count({
            where: { manga_id: mangaId },
        });

        const response = { ...manga.toJSON(), chapterCount };
        cache.set(cacheKey, response);

        res.json(response);
    } catch (error) {
        logger.error('Error fetching manga:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.patch(
    '/:mangaId',
    requireRole('admin'),
    [
        body('title').optional().isString().trim(),
        body('alt_title').optional().isString().trim(),
        body('description').optional().isString().trim(),
        body('artist').optional().isString().trim(),
        body('author').optional().isString().trim(),
        body('tags').optional().isString().trim(),
        body('content_rating').optional().isIn(['safe', 'suggestive', 'erotica', 'pornographic']),
        body('nsfw').optional().isBoolean(),
        body('status').optional().isIn(['ongoing', 'completed', 'hiatus', 'cancelled']),
        body('language').optional().isString().trim(),
        body('cover').optional().isString().trim(),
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

            const mangaId = req.params.mangaId;
            const manga = await db.Mangas.findByPk(mangaId);
            if (!manga) {
                return res.status(404).json({ error: 'Manga not found' });
            }

            const updatableFields = [
                'title',
                'alt_title',
                'description',
                'artist',
                'author',
                'tags',
                'content_rating',
                'nsfw',
                'status',
                'language',
                'cover',
            ];

            const updateData: Record<string, any> = {};
            for (const field of updatableFields) {
                if (req.body[field] !== undefined) {
                    const value =
                        typeof req.body[field] === 'string' && req.body[field].trim() === ''
                            ? null
                            : req.body[field];
                    if (field === 'title') {
                        updateData['display_title'] = value;
                    } else {
                        updateData[field] = value;
                    }
                }
            }

            await manga.update(updateData);

            logger.info(
                `${(req as any).user.username} (${
                    (req as any).user.id
                }) udpated manga metadata for ${mangaId} (${
                    updateData.title || manga.getDataValue('title')
                })`
            );

            createActivity({
                level: 'info',
                name: `Updated metadata for manga ${mangaId}`,
                type: 'MetaDataUpdated',
                userId: (req as any).user.id,
            });

            cache.del(`manga:${mangaId}`);
            cache.del('mangas_list');

            return res.json({ status: 'success', data: manga });
        } catch (error) {
            logger.error('Error updating manga:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

router.delete('/:mangaId', requireRole('admin'), async (req, res) => {
    try {
        const mangaId = req.params.mangaId;
        const manga = await db.Mangas.findByPk(mangaId);
        if (!manga) return res.status(404).json({ error: 'Manga not found' });
        const mangaTitle = manga.getDataValue('title');

        await db.Chapters.destroy({ where: { manga_id: mangaId } });
        await db.Mangas.destroy({ where: { id: mangaId } });

        logger.info(
            `${(req as any).user.username} (${
                (req as any).user.id
            }) deleted manga with ID ${mangaId} (${mangaTitle})`
        );

        createActivity({
            level: 'info',
            name: `Delete manga ${mangaId}`,
            type: 'MetaDataDeleted',
            userId: (req as any).user.id,
        });

        cache.del(`manga:${mangaId}`);
        cache.del('mangas_list');

        res.json({ message: 'Manga deleted successfully' });
    } catch (error) {
        logger.error('Error deleting manga:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/:mangaId/chapters', async (req: Request, res: Response) => {
    try {
        const mangaId = req.params.mangaId;
        const userId = (req as any).user.id;

        const offset = Number(req.query.offset) || 0;
        const limit = Number(req.query.limit) || 50;
        if (offset < 0 || limit <= 0 || isNaN(offset) || isNaN(limit))
            return res.status(400).json({ error: 'Invalid pagination parameters' });
        if (limit > 100) return res.status(400).json({ error: 'Limit exceeds maximum allowed' });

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
            current_page: chapter.ChapterProgresses?.[0]?.current_page ?? 0,
        }));

        res.json({ items: result, total });
    } catch (error) {
        logger.error('Error fetching manga chapters:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
