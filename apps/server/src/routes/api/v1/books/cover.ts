import express, { Request, Response } from 'express';
import logger from '../../../../util/logging/logger.js';
import { createActivity } from '../../../../services/activities.js';
import cache from '../../../../util/cache.js';
import { extractImagesFromCbz } from '../../../../services/fileExtractors/cbzFileExtractor.js';
import { CoverPathService } from '../../../../services/CoverPathService.js';
import { deleteFirstImage } from '../../../../services/deleteFirstImage.js';
import { fetchServerSettings } from '../../../../services/settings.js';
import { BookFormat } from '@inkami/shared/interfaces/BookAttributes';
import { findVisibleBook } from '../../../../services/access.js';
import { resolveBookPath } from '../../../../services/shelves.js';
import { db } from '../../../../db/initDatabase.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import path from 'path';
import fs from 'fs';
import { pipeline } from 'stream/promises';
import sharp from 'sharp';
import { guessMimeType } from '../../../../util/guessMimeType.js';
import { COVER_MAX_AGE, handleConditionalGet } from '../../../../util/httpCache.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /books/{bookId}/cover:
 *   get:
 *     summary: Get the cover image for a book
 *     description: Returns the externally saved book cover image. If no external cover exists the route redirects to the book's first image (`/books/{bookId}/images/0`).
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the book to fetch the cover for
 *       - in: query
 *         name: format
 *         required: false
 *         schema:
 *           type: string
 *           enum: [jpeg]
 *         description: Optional format to convert the returned image to (currently supports `jpeg`)
 *     responses:
 *       200:
 *         description: Image returned successfully
 *         content:
 *           image/*:
 *             schema:
 *               type: string
 *               format: binary
 *       302:
 *         description: Redirect to book images route when external cover not found
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req: Request<{ bookId: string }>, res: Response) => {
    const format = req.query.format as string | undefined;

    try {
        if (!req.params.bookId) {
            return res.status(400).json({ error: 'Book ID is required' });
        }

        const bookId = req.params.bookId;
        if (!bookId) {
            return res.status(400).json({ error: 'Invalid book ID' });
        }

        if (!(await findVisibleBook((req as any).user, String(bookId)))) {
            return res.status(404).json({ error: 'Book not found' });
        }

        const externalCoverPath = await CoverPathService.getBookCoverPath(bookId);
        if (!externalCoverPath || !fs.existsSync(externalCoverPath)) {
            // Just use the first page from images route
            return res.status(302).redirect('/api/v1/books/' + bookId + '/images/0');
        }

        if (await handleConditionalGet(req, res, externalCoverPath, COVER_MAX_AGE, format ?? '')) {
            return;
        }

        if (format === 'jpeg') {
            const imageBuffer = await sharp(externalCoverPath).jpeg().toBuffer();
            res.set('Content-Type', 'image/jpeg');
            res.set('Content-Disposition', `inline; filename="cover-book-${bookId}.jpeg"`);
            return res.send(imageBuffer);
        }

        // Custom file sending, because express's res.sendFile sometimes fails especially with certain file names
        const fileStream = fs.createReadStream(externalCoverPath);
        const ext = path.extname(externalCoverPath).slice(1);
        res.setHeader('Content-Type', guessMimeType(externalCoverPath));
        res.setHeader('Content-Disposition', `inline; filename="cover-book-${bookId}.${ext}"`);
        fileStream.pipe(res);

        fileStream.on('error', (err) => {
            logger.error('Error reading cover file:', err);
            if (!res.headersSent) {
                res.status(500).json({ error: 'Internal Server Error' });
            } else {
                res.destroy(err);
            }
        });
    } catch (error) {
        logger.error('Error fetching book cover route:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /books/{bookId}/cover:
 *   delete:
 *     summary: Delete the cover/first page image of a book
 *     description: Remove the cover/first page image from a book
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to delete the first page from
 *         schema:
 *           type: string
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
    '/',
    authenticate(),
    requireRole('admin'),
    async (req: Request<{ bookId: string }>, res: Response) => {
        try {
            if (!req.params.bookId) {
                return res.status(400).json({ error: 'Book ID is required' });
            }

            const bookId = req.params.bookId;
            if (!bookId) {
                return res.status(400).json({ error: 'Invalid book ID' });
            }

            const book = await db.Books.findByPk(bookId);
            if (!book) {
                return res.status(404).json({ error: 'Book not found' });
            }

            const bookPath = await resolveBookPath(book.get({ plain: true }));

            if (!fs.existsSync(bookPath)) {
                return res.status(404).json({ error: 'Book file not found' });
            }

            const bookFormat: BookFormat = book.getDataValue('format');

            const externalCoverPath = await CoverPathService.getBookCoverPath(bookId);
            if (externalCoverPath && fs.existsSync(externalCoverPath)) {
                fs.unlinkSync(externalCoverPath);
            }

            await deleteFirstImage(bookId, bookPath, bookFormat);

            const serverSettings = await fetchServerSettings();

            if (bookFormat === 'cbz' && serverSettings.saveBookCoversSeparately) {
                const images = await extractImagesFromCbz(bookPath);
                const coverPath = await CoverPathService.getBookCoverPath(bookId);

                if (images && images.length > 0 && coverPath && !fs.existsSync(coverPath)) {
                    await pipeline(images[0].stream(), fs.createWriteStream(coverPath));
                }
            }

            await book.update({
                total_pages: Math.max(0, book.getDataValue('total_pages') - 1),
                cover_version: book.getDataValue('cover_version') + 1,
            });

            cache.del(`book:${bookId}`);

            createActivity({
                level: 'warning',
                name: `Deleted first page for book ${bookId}`,
                type: 'DeletedFirstPage',
                userId: (req as any).user.id,
            });

            res.status(204).send();
        } catch (error) {
            if (error instanceof Error && error.message.includes('No image files found')) {
                return res.status(404).json({ error: 'No images found in book' });
            }
            logger.error('Error deleting first page of book:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

export default router;
