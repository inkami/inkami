import express from 'express';
import { StatsAttributes } from '../../../../common/interfaces/StatsAttributes.js';
import { db } from '../../../db/initDatabase.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import logger from '../../../util/logging/logger.js';
import { sequelize } from '../../../db/sequelize.js';
import { Transaction } from 'sequelize';
import cache from '../../../util/cache.js';

const statsRouter = express.Router();

statsRouter.use(authenticate());
statsRouter.use(requireRole('admin'));

/**
 * @openapi
 * /stats:
 *   get:
 *     summary: Get statistics about the manga and chapters
 *     tags: [Misc]
 *     responses:
 *       200:
 *         description: A summary of manga and chapter statistics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 totalManga:
 *                   type: integer
 *                   example: 100
 *                 totalChapters:
 *                   type: integer
 *                   example: 1000
 *                 totalPages:
 *                   type: integer
 *                   example: 10000
 *                 mangasPerContentRating:
 *                   type: object
 *                   properties:
 *                     safe:
 *                       type: integer
 *                       example: 50
 *                     suggestive:
 *                       type: integer
 *                       example: 30
 *                     erotica:
 *                       type: integer
 *                       example: 15
 *                     pornographic:
 *                       type: integer
 *                       example: 5
 *                 chaptersPerChapterType:
 *                   type: object
 *                   properties:
 *                     cbz:
 *                       type: integer
 *                       example: 600
 *                     cbr:
 *                       type: integer
 *                       example: 300
 *                     folder:
 *                       type: integer
 *                       example: 100
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
statsRouter.get('/', async (req, res) => {
    try {
        const cachedStats = cache.get<StatsAttributes>('stats');
        if (cachedStats) return res.json(cachedStats);

        const stats = await sequelize.transaction(
            {
                isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ,
                readOnly: true,
            },
            async (t) => {
                const [
                    totalManga,
                    totalChapters,
                    totalPagesRaw,
                    safe,
                    suggestive,
                    erotica,
                    pornographic,
                    cbz,
                    folder,
                ] = await Promise.all([
                    db.Mangas.count({ transaction: t }),
                    db.Chapters.count({ transaction: t }),
                    db.Chapters.sum('total_pages', { transaction: t }),
                    db.Mangas.count({ where: { content_rating: 'safe' }, transaction: t }),
                    db.Mangas.count({ where: { content_rating: 'suggestive' }, transaction: t }),
                    db.Mangas.count({ where: { content_rating: 'erotica' }, transaction: t }),
                    db.Mangas.count({ where: { content_rating: 'pornographic' }, transaction: t }),
                    db.Chapters.count({ where: { type: 'cbz' }, transaction: t }),
                    db.Chapters.count({ where: { type: 'folder' }, transaction: t }),
                ]);

                const stats: Partial<StatsAttributes> = {
                    totalManga,
                    totalChapters,
                    totalPages: totalPagesRaw ?? 0,
                    mangasPerContentRating: { safe, suggestive, erotica, pornographic },
                    chaptersPerChapterType: { cbz, folder },
                };

                return stats;
            }
        );

        cache.set('stats', stats, 300); // 5min

        res.json(stats);
    } catch (error) {
        logger.error('Error fetching stats:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default statsRouter;
