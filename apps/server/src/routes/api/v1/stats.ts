import express from 'express';
import { StatsAttributes } from '@inkami/shared/interfaces/StatsAttributes';
import { BookKind, BookKinds } from '@inkami/shared/interfaces/BookAttributes';
import { db } from '../../../db/initDatabase.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import logger from '../../../util/logging/logger.js';
import { sequelize } from '../../../db/sequelize.js';
import { Transaction, QueryTypes } from 'sequelize';
import cache from '../../../util/cache.js';
import { getFolders } from '../../../services/shelves.js';
import { CONFIG_PATH } from '../../../util/env.js';
import { check as checkdu } from 'diskusage';
import { readdir, stat } from 'fs/promises';
import path from 'path';
import { MangaBakaDownloadService } from '../../../services/MangaBakaDownloadService.js';

const statsRouter = express.Router();

type KindCount = { kind: BookKind; count: number };

function countsPerKind(rows: KindCount[]): Record<BookKind, number> {
    const counts = Object.fromEntries(BookKinds.map((kind) => [kind, 0])) as Record<
        BookKind,
        number
    >;
    for (const { kind, count } of rows) counts[kind] = Number(count);
    return counts;
}

statsRouter.use(authenticate());
statsRouter.use(requireRole('admin'));

/**
 * Recursively calculates the size of a directory
 * @param directory The directory path
 * @returns The total size of the directory in bytes
 */
const dirSize = async (directory: string): Promise<number> => {
    const files = await readdir(directory);

    const fileStats = await Promise.all(
        files.map(async (file) => {
            const filePath = path.join(directory, file);
            const fileStat = await stat(filePath);
            return { filePath, fileStat };
        })
    );

    const regularFiles = fileStats.filter(({ fileStat }) => !fileStat.isDirectory());
    const directories = fileStats.filter(({ fileStat }) => fileStat.isDirectory());

    const fileSize = regularFiles.reduce((acc, { fileStat }) => acc + fileStat.size, 0);

    const directorySizes = await Promise.all(directories.map(({ filePath }) => dirSize(filePath)));

    const directorySize = directorySizes.reduce((acc, size) => acc + size, 0);

    return fileSize + directorySize;
};

/**
 * @openapi
 * /stats:
 *   get:
 *     summary: Get statistics about the series and chapters
 *     tags: [Misc]
 *     parameters:
 *       - in: query
 *         name: refresh
 *         required: false
 *         description: Skip the 5 minute cache and recompute the statistics.
 *         schema: { type: boolean }
 *     responses:
 *       200:
 *         description: A summary of series and book statistics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 totalSeries:
 *                   type: integer
 *                   example: 100
 *                 totalBooks:
 *                   type: integer
 *                   example: 1000
 *                 totalPages:
 *                   type: integer
 *                   example: 10000
 *                 seriesPerContentRating:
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
 *                 booksPerFormat:
 *                   type: object
 *                   properties:
 *                     cbz:
 *                       type: integer
 *                       example: 600
 *                     cbr:
 *                       type: integer
 *                       example: 50
 *                     cbt:
 *                       type: integer
 *                       example: 300
 *                     folder:
 *                       type: integer
 *                       example: 100
 *                 booksPerKind:
 *                   type: object
 *                   properties:
 *                     chapter:
 *                       type: integer
 *                       example: 900
 *                     volume:
 *                       type: integer
 *                       example: 90
 *                     oneshot:
 *                       type: integer
 *                       example: 5
 *                     special:
 *                       type: integer
 *                       example: 5
 *                 topTags:
 *                   type: array
 *                   description: Top 10 most used tags
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                         example: 1
 *                       name:
 *                         type: string
 *                         example: "Action"
 *                       slug:
 *                         type: string
 *                         example: "action"
 *                       color:
 *                         type: string
 *                         enum: ["normal", "yellow", "red"]
 *                         example: "normal"
 *                       usageCount:
 *                         type: integer
 *                         example: 45
 *                 tagsPerColor:
 *                   type: object
 *                   properties:
 *                     normal:
 *                       type: integer
 *                       example: 120
 *                     yellow:
 *                       type: integer
 *                       example: 25
 *                     red:
 *                       type: integer
 *                       example: 8
 *                 fsStats:
 *                   type: object
 *                   properties:
 *                     library:
 *                       type: object
 *                       properties:
 *                         usedBytes:
 *                           type: integer
 *                           description: Actual disk space used by the library folder
 *                           example: 102400
 *                         maxPossibleBytes:
 *                           type: integer
 *                           description: Total filesystem capacity
 *                           example: 1073741824
 *                         freeBytes:
 *                           type: integer
 *                           description: Available free space on filesystem
 *                           example: 536870912
 *                     config:
 *                       type: object
 *                       properties:
 *                         usedBytes:
 *                           type: integer
 *                           description: Actual disk space used by the config folder
 *                           example: 204800
 *                         maxPossibleBytes:
 *                           type: integer
 *                           description: Total filesystem capacity
 *                           example: 1073741824
 *                         freeBytes:
 *                           type: integer
 *                           description: Available free space on filesystem
 *                           example: 536870912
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
        if (cachedStats && req.query.refresh !== 'true') return res.json(cachedStats);

        const dbStats = await sequelize.transaction(
            {
                isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ,
                readOnly: true,
            },
            async (t) => {
                const [
                    totalSeries,
                    totalBooks,
                    totalPagesRaw,
                    safe,
                    suggestive,
                    erotica,
                    pornographic,
                    cbz,
                    cbr,
                    folder,
                    cbt,
                    kindRows,
                    topTagsRaw,
                    normalTags,
                    yellowTags,
                    redTags,
                ] = await Promise.all([
                    db.Series.count({ transaction: t }),
                    db.Books.count({ transaction: t }),
                    db.Books.sum('total_pages', { transaction: t }),
                    db.Series.count({ where: { content_rating: 'safe' }, transaction: t }),
                    db.Series.count({ where: { content_rating: 'suggestive' }, transaction: t }),
                    db.Series.count({ where: { content_rating: 'erotica' }, transaction: t }),
                    db.Series.count({ where: { content_rating: 'pornographic' }, transaction: t }),
                    db.Books.count({ where: { format: 'cbz' }, transaction: t }),
                    db.Books.count({ where: { format: 'cbr' }, transaction: t }),
                    db.Books.count({ where: { format: 'folder' }, transaction: t }),
                    db.Books.count({ where: { format: 'cbt' }, transaction: t }),
                    db.Books.count({ group: ['kind'], transaction: t }),
                    sequelize.query(
                        `
                        SELECT t.id, t.name, t.slug, t.color, COUNT(mt.tag_id) as usage_count
                        FROM "Tags" t
                        LEFT JOIN "SeriesTags" mt ON t.id = mt.tag_id
                        GROUP BY t.id, t.name, t.slug, t.color
                        ORDER BY usage_count DESC
                        LIMIT 10
                        `,
                        {
                            type: QueryTypes.SELECT,
                            transaction: t,
                        }
                    ),
                    db.Tags.count({ where: { color: 'normal' }, transaction: t }),
                    db.Tags.count({ where: { color: 'yellow' }, transaction: t }),
                    db.Tags.count({ where: { color: 'red' }, transaction: t }),
                ]);

                const topTags = (topTagsRaw as any[]).map((tag) => ({
                    id: tag.id,
                    name: tag.name,
                    slug: tag.slug,
                    color: tag.color,
                    usageCount: parseInt(tag.usage_count) || 0,
                }));

                const stats: Partial<StatsAttributes> = {
                    totalSeries: totalSeries ?? 0,
                    totalBooks: totalBooks ?? 0,
                    totalPages: totalPagesRaw ?? 0,
                    seriesPerContentRating: { safe, suggestive, erotica, pornographic },
                    booksPerFormat: { cbz, cbr, folder, cbt },
                    booksPerKind: countsPerKind(kindRows as unknown as KindCount[]),
                    topTags,
                    tagsPerColor: { normal: normalTags, yellow: yellowTags, red: redTags },
                };

                return stats;
            }
        );

        const [library, configDu, configSize, mangabakaBytes] = await Promise.all([
            libraryDiskStats(),
            checkdu(CONFIG_PATH),
            dirSize(CONFIG_PATH),
            stat(MangaBakaDownloadService.getSqlitePath())
                .then((s) => s.size)
                .catch(() => 0),
        ]);

        const stats = {
            ...dbStats,
            fsStats: {
                library,
                config: {
                    usedBytes: Math.max(0, configSize - mangabakaBytes),
                    mangabakaBytes,
                    maxPossibleBytes: configDu.total,
                    freeBytes: configDu.available,
                },
            },
        };

        cache.set('stats', stats, 300); // 5min

        res.json(stats);
    } catch (error) {
        logger.error('Error fetching stats:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * Disk usage of all online shelf folders. Folders on the same disk count that disk only once.
 */
async function libraryDiskStats() {
    const folders = (await getFolders()).filter((f) => f.online);
    const results = await Promise.all(
        folders.map(async (f) => ({ du: await checkdu(f.path), size: await dirSize(f.path) }))
    );

    const disks = new Map<string, { total: number; available: number }>();
    for (const { du } of results) disks.set(`${du.total}:${du.available}`, du);

    return {
        usedBytes: results.reduce((acc, r) => acc + r.size, 0),
        maxPossibleBytes: [...disks.values()].reduce((acc, d) => acc + d.total, 0),
        freeBytes: [...disks.values()].reduce((acc, d) => acc + d.available, 0),
    };
}

export default statsRouter;
