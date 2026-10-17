import express from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { db } from '../../../db/initDatabase.js';
import { findVisibleManga, visibleMangaWhere } from '../../../services/access.js';
import logger from '../../../util/logging/logger.js';
import { withVolumesOnly } from '../../../services/volumesOnly.js';
import { ReadingListMangaAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';

const readingListsRouter = express.Router();

readingListsRouter.use(authenticate());

/**
 * @openapi
 * /readinglists:
 *   get:
 *     summary: Get the authenticated user's reading list
 *     description: Retrieve the list of mangas in the authenticated user's reading list, sorted by the date they were added (most recent first).
 *     tags: [ReadingLists]
 *     responses:
 *       200:
 *         description: A list of mangas in the user's reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 allOf:
 *                   - $ref: '#/components/schemas/MangaWithChapterCount'
 *                   - type: object
 *                     properties:
 *                       addedAt:
 *                         type: string
 *                         format: date-time
 *                         description: The date and time when the manga was added to the reading list
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingListsRouter.get('/', async (req, res) => {
    try {
        const userId = (req as any).user.id;

        const user = await db.Users.findByPk(userId, {
            include: [
                {
                    model: db.Mangas,
                    through: { attributes: ['addedAt'] },
                    where: await visibleMangaWhere((req as any).user),
                    required: false,
                    include: [
                        {
                            model: db.Chapters,
                            attributes: [],
                            required: false,
                        },
                        {
                            model: db.Tags,
                            attributes: ['id', 'slug', 'name', 'color'],
                            required: false,
                            through: { attributes: [] },
                        },
                    ],
                },
            ],
        });

        const mangasWithCounts = await Promise.all(
            ((user as any)?.Mangas || []).map(async (manga: any) => {
                const mangaData = manga.toJSON();

                const chapterCount = await db.Chapters.count({
                    where: { manga_id: manga.id },
                });

                return {
                    ...mangaData,
                    chapterCount,
                    addedAt: manga.ReadingLists?.addedAt,
                    ReadingLists: undefined,
                };
            })
        );

        const mangas = mangasWithCounts.sort(
            (a: ReadingListMangaAttributes, b: ReadingListMangaAttributes) =>
                new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
        );

        res.json(await withVolumesOnly(mangas));
    } catch (error) {
        logger.error('Error fetching reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /readinglists/{mangaId}:
 *   post:
 *     summary: Add a manga to the user's reading list
 *     description: Add a specific manga to the authenticated user's reading list.
 *     tags: [ReadingLists]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         schema:
 *           type: integer
 *         description: The ID of the manga to add to the reading list
 *     responses:
 *       201:
 *         description: Manga successfully added to reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 manga_id:
 *                   type: string
 *                 user_id:
 *                   type: integer
 *                 addedAt:
 *                   type: string
 *                   format: date-time
 *       400:
 *         description: Invalid manga ID
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Invalid manga ID"
 *       401:
 *         $ref: '#/components/responses/401'
 *       409:
 *         description: Manga already in reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Manga already in reading list"
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingListsRouter.post('/:mangaId', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const mangaId = req.params.mangaId;

        if (!mangaId) {
            return res.status(400).json({ error: 'Invalid manga ID' });
        }

        if (!(await findVisibleManga((req as any).user, String(mangaId)))) {
            return res.status(404).json({ error: 'Manga not found' });
        }

        const [entry, created] = await db.ReadingLists.findOrCreate({
            where: { user_id: userId, manga_id: mangaId },
        });

        if (!created) {
            return res.status(409).json({ error: 'Manga already in reading list' });
        }

        res.status(201).json(entry);
    } catch (error) {
        logger.error('Error adding to reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /readinglists/{mangaId}:
 *   delete:
 *     summary: Remove a manga from the user's reading list
 *     description: Remove a specific manga from the authenticated user's reading list.
 *     tags: [ReadingLists]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         schema:
 *           type: integer
 *         description: The ID of the manga to remove from the reading list
 *     responses:
 *       204:
 *         description: Manga successfully removed from reading list
 *       400:
 *         description: Invalid manga ID
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Invalid manga ID"
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         description: Manga not found in reading list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Manga not found in reading list"
 *       500:
 *         $ref: '#/components/responses/500'
 */
readingListsRouter.delete('/:mangaId', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const mangaId = req.params.mangaId;

        if (!mangaId) {
            return res.status(400).json({ error: 'Invalid manga ID' });
        }

        try {
            const deleted = await db.ReadingLists.destroy({
                where: { user_id: userId, manga_id: mangaId },
            });

            if (deleted === 0) {
                return res.status(404).json({ error: 'Manga not found in reading list' });
            }

            res.status(204).send();
        } catch (error) {
            console.error('Error removing from reading list:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    } catch (error) {
        logger.error('Error removing from reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default readingListsRouter;
