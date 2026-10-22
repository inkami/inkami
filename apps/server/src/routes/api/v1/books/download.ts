import express, { Request, Response } from 'express';
import logger from '../../../../util/logging/logger.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { findVisibleBook } from '../../../../services/access.js';
import { recheckFolderOnError, resolveFolderPath } from '../../../../services/shelves.js';
import { ZipArchive } from 'archiver';
import fs from 'fs';
import { formatBookLabel } from '@inkami/shared/bookLabel';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /books/{bookId}/download:
 *   get:
 *     summary: Download book by ID
 *     description: Download a specific book by its ID.
 *     tags: [Books]
 *     parameters:
 *       - in: path
 *         name: bookId
 *         required: true
 *         description: The ID of the book to download
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Book file found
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
router.get('/', authenticate(true), async (req: Request, res: Response) => {
    try {
        if (!req.params.bookId) {
            return res.status(400).json({ error: 'Book ID is required' });
        }

        const bookId = req.params.bookId;
        if (!bookId) {
            return res.status(400).json({ error: 'Invalid book ID' });
        }

        const found = await findVisibleBook((req as any).user, String(bookId));
        if (!found) return res.status(404).json({ error: 'Book not found' });
        const { book, series } = found;

        const bookName = book.getDataValue('title') || formatBookLabel(book.get({ plain: true }));
        const bookPath = await resolveFolderPath(
            series.getDataValue('folder_id'),
            book.getDataValue('file_path')
        );

        if (!fs.existsSync(bookPath)) {
            recheckFolderOnError(series.getDataValue('folder_id'));
            return res.status(404).json({ error: 'Book file not found' });
        }

        if (book.getDataValue('format') === 'folder') {
            res.setHeader(
                'Content-Disposition',
                `attachment; filename="${bookName} - ${bookId}.cbz"`
            );
            res.setHeader('Content-Type', 'application/zip');

            const archive = new ZipArchive({ zlib: { level: 9 } });

            archive.on('error', (err) => {
                logger.error('Archiver error:', err);
                res.end();
            });

            archive.pipe(res);
            archive.directory(bookPath, false);
            archive.finalize();
        } else {
            const fileEnding = book.getDataValue('file_path').split('.').pop();

            // Simply download the book file if it's not a folder
            res.download(bookPath, `${bookName} - ${bookId}.${fileEnding}`, (err) => {
                if (err) {
                    logger.error('Error downloading book:', err);
                    res.status(500).json({
                        error: 'Internal Server Error',
                    });
                }
            });
        }
    } catch (error) {
        logger.error('Error fetching book for download:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
