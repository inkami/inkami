import express, { Request, Response } from 'express';
import { ZipArchive } from 'archiver';
import { Readable } from 'stream';
import { once } from 'events';
import path from 'path';
import fs from 'fs';
import logger from '../../../../util/logging/logger.js';
import { getAllowedRatings } from '../../../../util/allowedRatings.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { isImageName } from '../../../../util/imageIdentifier.js';
import { dataPath } from '../../../../util/paths.js';
import { extractImagesFromCbz } from '../../../../services/fileExtractors/cbzFileExtractor.js';
import { extractImagesFromCbt } from '../../../../services/fileExtractors/cbtFileExtractor.js';
import { db } from '../../../../db/initDatabase.js';

const router = express.Router({ mergeParams: true });

type Page = { extension: string; size: number; open: () => Readable | Buffer };

/**
 * @openapi
 * /chapters/{chapterId}/pages-archive:
 *   get:
 *     summary: Download a chapter's pages for offline reading
 *     description: >
 *       Streams a ZIP of the chapter's page images in reading order, named `0000.jpg`, `0001.png`
 *       and so on, so that page `n` is the same image as `/chapters/{chapterId}/images/{n}`.
 *       Entries are stored without compression. As the archive is streamed there is no
 *       `Content-Length`; `X-Uncompressed-Size` holds the total size of the images instead.
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to download
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: ZIP of the chapter's pages
 *         headers:
 *           X-Page-Count:
 *             description: Number of pages in the archive
 *             schema:
 *               type: integer
 *           X-Uncompressed-Size:
 *             description: Total size of the page images in bytes
 *             schema:
 *               type: integer
 *         content:
 *           application/zip:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(true), async (req: Request, res: Response) => {
    try {
        const chapter = await db.Chapters.findByPk(String(req.params.chapterId), {
            attributes: ['id', 'file_path', 'type', 'manga_id'],
        });
        if (!chapter) return res.status(404).json({ error: 'Chapter not found' });

        const manga = await db.Mangas.findByPk(chapter.getDataValue('manga_id'));
        if (!manga) return res.status(404).json({ error: 'Manga not found' });

        const isAdmin = (req as any).user?.role === 'admin';
        const maxContentRating = (req as any).user?.max_content_rating || 'safe';
        const allowedRatings = getAllowedRatings(maxContentRating, isAdmin);
        const mangaRating = manga.getDataValue('content_rating') || 'safe';

        if (!allowedRatings.includes(mangaRating)) {
            return res
                .status(403)
                .json({ error: 'You do not have permission to access this chapter' });
        }

        const chapterPath = path.join(dataPath, chapter.getDataValue('file_path'));
        if (!fs.existsSync(chapterPath)) {
            return res.status(404).json({ error: 'Chapter file not found' });
        }

        const pages = await listPages(chapterPath, chapter.getDataValue('type'));
        if (!pages) return res.status(400).json({ error: 'Unsupported chapter type' });
        if (!pages.length) return res.status(404).json({ error: 'No valid images found' });

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${chapter.getDataValue('id')}.zip"`
        );
        res.setHeader('X-Page-Count', String(pages.length));
        res.setHeader('X-Uncompressed-Size', String(pages.reduce((sum, p) => sum + p.size, 0)));

        const archive = new ZipArchive({ store: true });
        archive.on('error', (err) => {
            logger.error('Archiver error:', err);
            res.end();
        });
        archive.pipe(res);

        let aborted = false;
        res.on('close', () => {
            if (res.writableFinished) return;
            aborted = true;
            archive.abort();
        });

        for (const [index, page] of pages.entries()) {
            if (aborted) return;
            const name = `${String(index).padStart(4, '0')}${page.extension}`;
            const added = once(archive, 'entry');
            archive.append(page.open(), { name });
            await Promise.race([added, once(res, 'close')]);
        }
        if (!aborted) await archive.finalize();
    } catch (error) {
        logger.error('Error creating chapter pages archive:', error);
        if (!res.headersSent) res.status(500).json({ error: 'Internal Server Error' });
        else res.end();
    }
});

/** Pages in the same order as `/chapters/{chapterId}/images/{n}`, or null for unknown types. */
async function listPages(chapterPath: string, type: string): Promise<Page[] | null> {
    switch (type) {
        case 'cbz': {
            const images = (await extractImagesFromCbz(chapterPath)) ?? [];
            return images.map((file) => ({
                extension: path.extname(file.path).toLowerCase(),
                size: file.uncompressedSize,
                open: () => file.stream() as unknown as Readable,
            }));
        }
        case 'cbt': {
            const images = (await extractImagesFromCbt(chapterPath)) ?? [];
            return images.map((image) => ({
                extension: path.extname(image.path).toLowerCase(),
                size: image.buffer.length,
                open: () => image.buffer,
            }));
        }
        case 'folder': {
            const files = (await fs.promises.readdir(chapterPath))
                .filter((name) => isImageName(name))
                .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
            return Promise.all(
                files.map(async (name) => {
                    const filePath = path.join(chapterPath, name);
                    const { size } = await fs.promises.stat(filePath);
                    return {
                        extension: path.extname(name).toLowerCase(),
                        size,
                        open: () => fs.createReadStream(filePath),
                    };
                })
            );
        }
        default:
            return null;
    }
}

export default router;
