import express, { Request, Response } from 'express';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { extractImagesFromCbt } from '../../../../services/fileExtractors/cbtFileExtractor.js';
import { guessMimeType } from '../../../../util/guessMimeType.js';
import { isImageName } from '../../../../util/imageIdentifier.js';
import { extractImagesFromCbz } from '../../../../services/fileExtractors/cbzFileExtractor.js';
import logger from '../../../../util/logging/logger.js';
import { dataPath } from '../../../../util/paths.js';
import { CoverPathService } from '../../../../services/CoverPathService.js';
import { getAllowedRatings } from '../../../../util/allowedRatings.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { db } from '../../../../db/initDatabase.js';
import path from 'path';
import fs from 'fs';

const router = express.Router({ mergeParams: true });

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
router.get('/:pageIndex', authenticate(true), async (req: Request, res: Response) => {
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
});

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
