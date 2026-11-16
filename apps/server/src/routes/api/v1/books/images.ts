import express, { Request, Response } from 'express';
import sharp from 'sharp';
import { listCbtPages, openCbtPage } from '../../../../services/fileExtractors/cbtFileExtractor.js';
import { guessMimeType } from '../../../../util/guessMimeType.js';
import { isImageName } from '../../../../util/imageIdentifier.js';
import { extractImagesFromCbz } from '../../../../services/fileExtractors/cbzFileExtractor.js';
import {
    listCbrPages,
    readCbrEntry,
} from '../../../../services/fileExtractors/cbrFileExtractor.js';
import logger from '../../../../util/logging/logger.js';
import { findVisibleBook } from '../../../../services/access.js';
import { recheckFolderOnError, resolveFolderPath } from '../../../../services/shelves.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { handleConditionalGet, PAGE_MAX_AGE } from '../../../../util/httpCache.js';
import path from 'path';
import fs from 'fs';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /books/{bookId}/images/{pageIndex}:
 *   get:
 *     summary: Get a specific page image of a book
 *     description: Fetch a specific page image from a book by its ID and page index.
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to fetch the image from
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
    '/:pageIndex',
    authenticate(true),
    async (req: Request<{ bookId: string; pageIndex: string }>, res: Response) => {
        try {
            const bookId = req.params.bookId;
            const pageIndex = parseInt(req.params.pageIndex, 10);
            const format = (req.query.format as string)?.toLowerCase() || null;

            if (isNaN(pageIndex) || pageIndex < 0) {
                return res.status(400).json({ error: 'Invalid page index' });
            }

            const found = await findVisibleBook((req as any).user, String(bookId));
            if (!found) return res.status(404).json({ error: 'Book not found' });
            const { book, series } = found;

            const bookPath: string = await resolveFolderPath(
                series.getDataValue('folder_id'),
                book.getDataValue('file_path')
            );
            const type: 'cbz' | 'cbr' | 'folder' | 'cbt' = book.getDataValue('format');

            if (!fs.existsSync(bookPath)) {
                recheckFolderOnError(series.getDataValue('folder_id'));
                return res.status(404).json({ error: 'Book file not found' });
            }

            // Archives: the archive itself is the source, so check freshness before extracting
            if (type === 'cbz' || type === 'cbr' || type === 'cbt') {
                const variant = `${pageIndex}${format ? `-${format}` : ''}`;
                if (await handleConditionalGet(req, res, bookPath, PAGE_MAX_AGE, variant)) return;
            }

            switch (type) {
                case 'cbz':
                    await serveCbzImage(bookPath, pageIndex, format, res);
                    break;

                case 'cbr':
                    await serveCbrImage(bookPath, pageIndex, format, res);
                    break;

                case 'folder':
                    await serveFolderImage(bookPath, pageIndex, format, req, res);
                    break;

                case 'cbt':
                    await serveCbtImage(bookPath, pageIndex, format, res);
                    break;

                default:
                    return res.status(400).json({ error: 'Unsupported book type' });
            }
        } catch (error) {
            logger.error('Error fetching book images:', error);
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

async function serveCbrImage(
    cbrPath: string,
    pageIndex: number,
    format: string | null,
    res: express.Response
) {
    const { pages } = await listCbrPages(cbrPath);
    if (!pages.length) return res.status(404).json({ error: 'No valid images found' });

    if (pageIndex < 0 || pageIndex >= pages.length) {
        return res.status(404).json({ error: 'Page not found' });
    }

    const page = pages[pageIndex];
    const buffer = await readCbrEntry(cbrPath, page.name);

    if (format === 'jpeg') {
        res.setHeader('Content-Type', 'image/jpeg');
        sharp(buffer).jpeg().pipe(res);
    } else {
        res.setHeader('Content-Type', guessMimeType(page.name));
        res.end(buffer);
    }
}

async function serveFolderImage(
    folderPath: string,
    pageIndex: number,
    format: string | null,
    req: express.Request,
    res: express.Response
) {
    const files = (await fs.promises.readdir(folderPath))
        .filter((name) => isImageName(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (pageIndex < 0 || pageIndex >= files.length) {
        return res.status(404).json({ error: 'Page not found' });
    }

    const imagePath = path.join(folderPath, files[pageIndex]);
    if (await handleConditionalGet(req, res, imagePath, PAGE_MAX_AGE, format ?? '')) return;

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
    const pages = await listCbtPages(cbtPath);
    if (!pages?.length) return res.status(404).json({ error: 'No valid images found' });

    if (pageIndex < 0 || pageIndex >= pages.length)
        return res.status(404).json({ error: 'Page not found' });

    const page = pages[pageIndex];

    if (format === 'jpeg') {
        res.setHeader('Content-Type', 'image/jpeg');
        openCbtPage(cbtPath, page).pipe(sharp().jpeg()).pipe(res);
    } else {
        res.setHeader('Content-Type', guessMimeType(page.path));
        res.setHeader('Content-Length', String(page.size));
        openCbtPage(cbtPath, page).pipe(res);
    }
}

export default router;
