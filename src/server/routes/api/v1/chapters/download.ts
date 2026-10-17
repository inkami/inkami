import express, { Request, Response } from 'express';
import logger from '../../../../util/logging/logger.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { findVisibleChapter } from '../../../../services/access.js';
import { recheckFolderOnError, resolveFolderPath } from '../../../../services/shelves.js';
import { ZipArchive } from 'archiver';
import fs from 'fs';

const router = express.Router({ mergeParams: true });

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
router.get('/', authenticate(true), async (req: Request, res: Response) => {
    try {
        if (!req.params.chapterId) {
            return res.status(400).json({ error: 'Chapter ID is required' });
        }

        const chapterId = req.params.chapterId;
        if (!chapterId) {
            return res.status(400).json({ error: 'Invalid chapter ID' });
        }

        const found = await findVisibleChapter((req as any).user, String(chapterId));
        if (!found) return res.status(404).json({ error: 'Chapter not found' });
        const { chapter, manga } = found;

        const chapterName =
            chapter.getDataValue('title') || `Chapter ${chapter.getDataValue('chapter_number')}`;
        const chapterPath = await resolveFolderPath(
            manga.getDataValue('folder_id'),
            chapter.getDataValue('file_path')
        );

        if (!fs.existsSync(chapterPath)) {
            recheckFolderOnError(manga.getDataValue('folder_id'));
            return res.status(404).json({ error: 'Chapter file not found' });
        }

        if (chapter.getDataValue('type') === 'folder') {
            res.setHeader(
                'Content-Disposition',
                `attachment; filename="${chapterName} - ${chapterId}.cbz"`
            );
            res.setHeader('Content-Type', 'application/zip');

            const archive = new ZipArchive({ zlib: { level: 9 } });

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

export default router;
