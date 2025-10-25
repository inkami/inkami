import express, { Request, Response } from 'express';
import logger from '../../../util/logging/logger.js';
import path from 'path';
import fs from 'fs';
import { dataPath } from '../../../util/paths.js';
import { extractImagesFromCbz } from '../../../services/fileExtractors/cbzFileExtractor.js';
import { Op } from 'sequelize';
import sharp from 'sharp';
import archiver from 'archiver';
import { authenticate } from '../../../middleware/authenticateToken.js';
import cache from '../../../util/cache.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { ChapterType } from '../../../../common/interfaces/ChapterAttributes.js';
import { deleteFirstImage } from '../../../services/deleteFirstImage.js';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../services/activities.js';
import { isImageName } from '../../../util/imageIdentifier.js';
import { getAllowedRatings } from '../../../util/allowedRatings.js';
import { fetchServerSettings } from '../../../services/settings.js';
import { guessMimeType } from '../../../util/guessMimeType.js';
import { CoverPathService } from '../../../services/CoverPathService.js';
import { extractImagesFromCbt } from '../../../services/fileExtractors/cbtFileExtractor.js';
import { fileTypeFromBuffer } from 'file-type';

const router = express.Router();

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
router.get('/:chapterId', authenticate(), async (req: Request, res: Response) => {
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
router.delete(
    '/:chapterId',
    authenticate(),
    requireRole('admin'),
    async (req: Request, res: Response) => {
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
    }
);

/**
 * @openapi
 * /chapters/{chapterId}/download:
 *   get:
 *     summary: Download chapter by ID
 *     description: Download a specific chapter by its ID.
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to download
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Chapter file found
 *         content:
 *           application/zip:
 *             schema:
 *               type: string
 *               format: binary
 *           application/octet-stream:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/:chapterId/download', authenticate(true), async (req: Request, res: Response) => {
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

        const manga = await db.Mangas.findByPk(chapter.getDataValue('manga_id'));
        if (!manga) {
            return res.status(404).json({ error: 'Manga not found' });
        }

        const isAdmin = (req as any).user?.role === 'admin';
        const maxContentRating = (req as any).user?.max_content_rating || 'safe';
        const allowedRatings = getAllowedRatings(maxContentRating, isAdmin);

        if (!allowedRatings.includes(manga.getDataValue('content_rating'))) {
            return res
                .status(403)
                .json({ error: 'You do not have permission to access this chapter' });
        }

        const chapterName =
            chapter.getDataValue('title') || `Chapter ${chapter.getDataValue('chapter_number')}`;
        const chapterPath = path.join(dataPath, chapter.getDataValue('file_path'));

        if (!fs.existsSync(chapterPath)) {
            return res.status(404).json({ error: 'Chapter file not found' });
        }

        if (chapter.getDataValue('type') === 'folder') {
            res.setHeader(
                'Content-Disposition',
                `attachment; filename="${chapterName} - ${chapterId}.cbz"`
            );
            res.setHeader('Content-Type', 'application/zip');

            const archive = archiver('zip', { zlib: { level: 9 } });

            archive.on('error', (err) => {
                logger.error('Archiver error:', err);
                res.end();
            });

            archive.pipe(res);
            archive.directory(chapterPath, false);
            archive.finalize();
        } else {
            const fileEnding = chapter.getDataValue('file_path').split('.').pop();

            // Simply download the chapter file if it's not a folder
            res.download(chapterPath, `${chapterName} - ${chapterId}.${fileEnding}`, (err) => {
                if (err) {
                    logger.error('Error downloading chapter:', err);
                    res.status(500).json({
                        error: 'Internal Server Error',
                    });
                }
            });
        }
    } catch (error) {
        logger.error('Error fetching chapter for download:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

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
router.get('/:chapterId/readerdata', authenticate(), async (req: Request, res: Response) => {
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

/**
 * @openapi
 * /chapters/{chapterId}/firstpage:
 *   delete:
 *     summary: Delete the first page of a chapter
 *     description: Remove the first page image from a chapter
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to delete the first page from
 *         schema:
 *           type: integer
 *     responses:
 *       204:
 *         description: First page deleted successfully
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.delete(
    '/:chapterId/firstpage',
    authenticate(),
    requireRole('admin'),
    async (req: Request, res: Response) => {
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

            const chapterPath = path.join(dataPath, chapter.getDataValue('file_path'));

            if (!fs.existsSync(chapterPath)) {
                return res.status(404).json({ error: 'Chapter file not found' });
            }

            const chapterType: ChapterType = chapter.getDataValue('type');

            const externalCoverPath = await CoverPathService.getChapterCoverPath(chapterId);
            if (externalCoverPath && fs.existsSync(externalCoverPath)) {
                fs.unlinkSync(externalCoverPath);
            }

            await deleteFirstImage(chapterId.toString(), chapterPath, chapterType);

            const serverSettings = await fetchServerSettings();

            if (chapterType === 'cbz' && serverSettings.saveChapterCoversSeparately) {
                const images = await extractImagesFromCbz(chapterPath);
                if (!images || images.length === 0) return;

                const coverPath = await CoverPathService.getChapterCoverPath(chapterId);

                if (fs.existsSync(coverPath)) return;

                const readStream = images[0].stream();
                const writeStream = fs.createWriteStream(coverPath);

                readStream.pipe(writeStream);
            }

            await chapter.update({
                total_pages: Math.max(0, chapter.getDataValue('total_pages') - 1),
                cover_version: chapter.getDataValue('cover_version') + 1,
            });

            cache.del(`chapter:${chapterId}`);

            createActivity({
                level: 'warning',
                name: `Deleted first page for chapter ${chapterId}`,
                type: 'DeletedFirstPage',
                userId: (req as any).user.id,
            });

            res.status(204).send();
        } catch (error) {
            if (error instanceof Error && error.message.includes('No image files found')) {
                return res.status(404).json({ error: 'No images found in chapter' });
            }
            logger.error('Error deleting first page of chapter:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /chapters/{chapterId}/images/{pageIndex}:
 *   get:
 *     summary: Get a specific page image of a chapter
 *     description: Fetch a specific page image from a chapter by its ID and page index.
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to fetch the image from
 *         schema:
 *           type: integer
 *       - in: path
 *         name: pageIndex
 *         required: true
 *         description: The index of the page to fetch
 *         schema:
 *           type: integer
 *       - in: query
 *         name: format
 *         required: false
 *         description: The desired image format (e.g., jpeg, png)
 *         schema:
 *           type: string
 *       - in: query
 *         name: allowExternal
 *         required: false
 *         description: Whether to return separate cover image if pageIndex is 0 (default - true)
 *         schema:
 *           type: boolean
 *     responses:
 *       200:
 *         description: Page image fetched successfully
 *         content:
 *           image/jpeg:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get(
    '/:chapterId/images/:pageIndex',
    authenticate(true),
    async (req: Request, res: Response) => {
        try {
            const chapterId = req.params.chapterId;
            const pageIndex = parseInt(req.params.pageIndex, 10);
            const format = (req.query.format as string)?.toLowerCase() || null;
            const allowExternal = req.query.allowExternal !== 'false';

            if (isNaN(pageIndex) || pageIndex < 0) {
                return res.status(400).json({ error: 'Invalid page index' });
            }

            const chapter = await db.Chapters.findByPk(chapterId, {
                attributes: ['id', 'file_path', 'type', 'manga_id'],
            });
            if (!chapter) {
                return res.status(404).json({ error: 'Chapter not found' });
            }

            const manga = await db.Mangas.findByPk(chapter.getDataValue('manga_id'));
            if (!manga) {
                return res.status(404).json({ error: 'Manga not found' });
            }

            const isAdmin = (req as any).user?.role === 'admin';
            const maxContentRating = (req as any).user?.max_content_rating || 'safe';
            const allowedRatings = getAllowedRatings(maxContentRating, isAdmin);
            const mangaRating = manga.getDataValue('content_rating') || 'safe';

            if (!allowedRatings.includes(mangaRating)) {
                return res
                    .status(403)
                    .json({ error: 'You do not have permission to access this chapter' });
            }

            if (pageIndex === 0 && allowExternal) {
                const coverPath = await CoverPathService.getChapterCoverPath(chapterId);

                if (coverPath && fs.existsSync(coverPath)) {
                    if (format === 'jpeg') {
                        res.setHeader('Content-Type', 'image/jpeg');
                        fs.createReadStream(coverPath).pipe(sharp().jpeg()).pipe(res);
                    } else {
                        res.setHeader('Content-Type', guessMimeType(coverPath));
                        fs.createReadStream(coverPath).pipe(res);
                    }
                    return;
                }
            }

            const chapterPath: string = path.join(dataPath, chapter.getDataValue('file_path'));
            const type: 'cbz' | 'cbr' | 'folder' | 'cbt' = chapter.getDataValue('type');

            if (!fs.existsSync(chapterPath)) {
                return res.status(404).json({ error: 'Chapter file not found' });
            }

            switch (type) {
                case 'cbz':
                    await serveCbzImage(chapterPath, pageIndex, format, res);
                    break;

                case 'cbr':
                    throw new Error('CBR support is not implemented yet');

                case 'folder':
                    await serveFolderImage(chapterPath, pageIndex, format, res);
                    break;

                case 'cbt':
                    await serveCbtImage(chapterPath, pageIndex, format, res);
                    break;

                default:
                    return res.status(400).json({ error: 'Unsupported chapter type' });
            }
        } catch (error) {
            logger.error('Error fetching chapter images:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

async function serveCbzImage(
    cbzPath: string,
    pageIndex: number,
    format: string | null,
    res: express.Response
) {
    const images = await extractImagesFromCbz(cbzPath);

    if (!images?.length) {
        return res.status(404).json({ error: 'No valid images found' });
    }

    images.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));

    if (pageIndex < 0 || pageIndex >= images.length) {
        return res.status(404).json({ error: 'Page not found' });
    }

    const targetFile = images[pageIndex];

    if (format === 'jpeg') {
        res.setHeader('Content-Type', 'image/jpeg');
        targetFile.stream().pipe(sharp().jpeg()).pipe(res);
    } else {
        res.setHeader('Content-Type', guessMimeType(targetFile.path));
        targetFile.stream().pipe(res);
    }
}

async function serveFolderImage(
    folderPath: string,
    pageIndex: number,
    format: string | null,
    res: express.Response
) {
    const files = (await fs.promises.readdir(folderPath))
        .filter((name) => isImageName(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (pageIndex < 0 || pageIndex >= files.length) {
        return res.status(404).json({ error: 'Page not found' });
    }

    const imagePath = path.join(folderPath, files[pageIndex]);

    if (format === 'jpeg') {
        res.setHeader('Content-Type', 'image/jpeg');
        fs.createReadStream(imagePath).pipe(sharp().jpeg()).pipe(res);
    } else {
        res.setHeader('Content-Type', guessMimeType(imagePath));
        fs.createReadStream(imagePath).pipe(res);
    }
}

async function serveCbtImage(
    cbtPath: string,
    pageIndex: number,
    format: string | null,
    res: express.Response
) {
    const images = await extractImagesFromCbt(cbtPath);
    if (!images?.length) return res.status(404).json({ error: 'No valid images found' });

    if (pageIndex < 0 || pageIndex >= images.length)
        return res.status(404).json({ error: 'Page not found' });

    const { buffer } = images[pageIndex];

    const mime = (await fileTypeFromBuffer(buffer))?.mime || 'application/octet-stream';
    res.setHeader('Content-Type', format === 'jpeg' ? 'image/jpeg' : mime);

    const image = sharp(buffer);
    if (format === 'jpeg') {
        image.jpeg().pipe(res);
    } else {
        image.pipe(res);
    }
}

export default router;
