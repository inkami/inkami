import express from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { db } from '../../../db/initDatabase.js';
import logger from '../../../util/logging/logger.js';
import { ReadingListMangaAttributes } from '../../../../common/interfaces/ReadingListAttributes.js';

const readingListsRouter = express.Router();

readingListsRouter.use(authenticate());

readingListsRouter.get('/', async (req, res) => {
    try {
        const userId = (req as any).user.id;

        const user = await db.Users.findByPk(userId, {
            include: [
                {
                    model: db.Mangas,
                    through: { attributes: ['addedAt'] },
                },
            ],
        });

        const mangas = ((user as any)?.Mangas || [])
            .map((manga: any) => {
                const mangaData = manga.toJSON();
                return {
                    ...mangaData,
                    addedAt: manga.ReadingLists?.addedAt,
                    ReadingLists: undefined,
                };
            })
            .sort(
                (a: ReadingListMangaAttributes, b: ReadingListMangaAttributes) =>
                    new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
            );

        res.json(mangas);
    } catch (error) {
        logger.error('Error fetching reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

readingListsRouter.post('/:mangaId', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const mangaId = parseInt(req.params.mangaId, 10);

        if (isNaN(mangaId)) {
            return res.status(400).json({ error: 'Invalid manga ID' });
        }

        try {
            const [entry, created] = await db.ReadingLists.findOrCreate({
                where: { user_id: userId, manga_id: mangaId },
            });

            if (!created) {
                return res.status(409).json({ error: 'Manga already in reading list' });
            }

            res.status(201).json(entry);
        } catch (error) {
            console.error('Error adding to reading list:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    } catch (error) {
        logger.error('Error adding to reading list:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

readingListsRouter.delete('/:mangaId', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const mangaId = parseInt(req.params.mangaId, 10);

        if (isNaN(mangaId)) {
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
