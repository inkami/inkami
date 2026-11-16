import express, { Request, Response } from 'express';
import { ZipArchive } from 'archiver';
import { Readable } from 'stream';
import { once } from 'events';
import path from 'path';
import fs from 'fs';
import logger from '../../../../util/logging/logger.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { isImageName } from '../../../../util/imageIdentifier.js';
import { findVisibleBook } from '../../../../services/access.js';
import { recheckFolderOnError, resolveFolderPath } from '../../../../services/shelves.js';
import { extractImagesFromCbz } from '../../../../services/fileExtractors/cbzFileExtractor.js';
import { extractImagesFromCbt } from '../../../../services/fileExtractors/cbtFileExtractor.js';
import {
    listCbrPages,
    readCbrEntry,
} from '../../../../services/fileExtractors/cbrFileExtractor.js';

const router = express.Router({ mergeParams: true });

type Page = { extension: string; size: number; open: () => Readable | Buffer };

/**
 * @openapi
 * /books/{bookId}/pages-archive:
 *   get:
 *     summary: Download a book's pages for offline reading
 *     description: >
 *       Streams a ZIP of the book's page images in reading order, named `0000.jpg`, `0001.png`
 *       and so on, so that page `n` is the same image as `/books/{bookId}/images/{n}`.
 *       Entries are stored without compression. As the archive is streamed there is no
 *       `Content-Length`; `X-Uncompressed-Size` holds the total size of the images instead.
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to download
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: ZIP of the book's pages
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
        const found = await findVisibleBook((req as any).user, String(req.params.bookId));
        if (!found) return res.status(404).json({ error: 'Book not found' });
        const { book, series } = found;

        const bookPath = await resolveFolderPath(
            series.getDataValue('folder_id'),
            book.getDataValue('file_path')
        );
        if (!fs.existsSync(bookPath)) {
            recheckFolderOnError(series.getDataValue('folder_id'));
            return res.status(404).json({ error: 'Book file not found' });
        }

        const pages = await listPages(bookPath, book.getDataValue('format'));
        if (!pages) return res.status(400).json({ error: 'Unsupported book type' });
        if (!pages.length) return res.status(404).json({ error: 'No valid images found' });

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${book.getDataValue('id')}.zip"`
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
        logger.error('Error creating book pages archive:', error);
        if (!res.headersSent) res.status(500).json({ error: 'Internal Server Error' });
        else res.end();
    }
});

/** Pages in the same order as `/books/{bookId}/images/{n}`, or null for unknown types. */
async function listPages(bookPath: string, type: string): Promise<Page[] | null> {
    switch (type) {
        case 'cbz': {
            const images = (await extractImagesFromCbz(bookPath)) ?? [];
            return images.map((file) => ({
                extension: path.extname(file.path).toLowerCase(),
                size: file.uncompressedSize,
                open: () => file.stream() as unknown as Readable,
            }));
        }
        case 'cbr': {
            const { pages } = await listCbrPages(bookPath);
            return pages.map((page) => ({
                extension: path.extname(page.name).toLowerCase(),
                size: page.size,
                // Extract lazily, so only one page is held in memory at a time
                open: () =>
                    Readable.from(
                        (async function* () {
                            yield await readCbrEntry(bookPath, page.name);
                        })(),
                        { objectMode: false }
                    ),
            }));
        }
        case 'cbt': {
            const images = (await extractImagesFromCbt(bookPath)) ?? [];
            return images.map((image) => ({
                extension: path.extname(image.path).toLowerCase(),
                size: image.buffer.length,
                open: () => image.buffer,
            }));
        }
        case 'folder': {
            const files = (await fs.promises.readdir(bookPath))
                .filter((name) => isImageName(name))
                .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
            return Promise.all(
                files.map(async (name) => {
                    const filePath = path.join(bookPath, name);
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
