import express, { Request, Response } from 'express';
import logger from '../../../../util/logging/logger.js';
import { createActivity } from '../../../../services/activities.js';
import cache from '../../../../util/cache.js';
import { extractImagesFromCbz } from '../../../../services/fileExtractors/cbzFileExtractor.js';
import { CoverPathService } from '../../../../services/CoverPathService.js';
import { deleteFirstImage } from '../../../../services/deleteFirstImage.js';
import { fetchServerSettings } from '../../../../services/settings.js';
import { ChapterType } from '../../../../../common/interfaces/ChapterAttributes.js';
import { findVisibleChapter } from '../../../../services/access.js';
import { resolveChapterPath } from '../../../../services/shelves.js';
import { db } from '../../../../db/initDatabase.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import { guessMimeType } from '../../../../util/guessMimeType.js';
import { COVER_MAX_AGE, handleConditionalGet } from '../../../../util/httpCache.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /chapters/{chapterId}/cover:
 *   get:
 *     summary: Get the cover image for a chapter
 *     description: Returns the externally saved chapter cover image. If no external cover exists the route redirects to the chapter's first image (`/chapters/{chapterId}/images/0`).
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the chapter to fetch the cover for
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
 *         description: Redirect to chapter images route when external cover not found
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req: Request, res: Response) => {
    const format = req.query.format as string | undefined;

    try {
        if (!req.params.chapterId) {
            return res.status(400).json({ error: 'Chapter ID is required' });
        }

        const chapterId = req.params.chapterId;
        if (!chapterId) {
            return res.status(400).json({ error: 'Invalid chapter ID' });
        }

        if (!(await findVisibleChapter((req as any).user, String(chapterId)))) {
            return res.status(404).json({ error: 'Chapter not found' });
        }

        const externalCoverPath = await CoverPathService.getChapterCoverPath(chapterId);
        if (!externalCoverPath || !fs.existsSync(externalCoverPath)) {
            // Just use the first page from images route
            return res.status(302).redirect('/api/v1/chapters/' + chapterId + '/images/0');
        }

        if (await handleConditionalGet(req, res, externalCoverPath, COVER_MAX_AGE, format ?? '')) {
            return;
        }

        if (format === 'jpeg') {
            const imageBuffer = await sharp(externalCoverPath).jpeg().toBuffer();
            res.set('Content-Type', 'image/jpeg');
            res.set('Content-Disposition', `inline; filename="cover-chapter-${chapterId}.jpeg"`);
            return res.send(imageBuffer);
        }

        // Custom file sending, because express's res.sendFile sometimes fails especially with certain file names
        const fileStream = fs.createReadStream(externalCoverPath);
        const ext = path.extname(externalCoverPath).slice(1);
        res.setHeader('Content-Type', guessMimeType(externalCoverPath));
        res.setHeader(
            'Content-Disposition',
            `inline; filename="cover-chapter-${chapterId}.${ext}"`
        );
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
        logger.error('Error fetching chapter cover route:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /chapters/{chapterId}/cover:
 *   delete:
 *     summary: Delete the cover/first page image of a chapter
 *     description: Remove the cover/first page image from a chapter
 *     tags: [Chapters]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         description: The ID of the chapter to delete the first page from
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
router.delete('/', authenticate(), requireRole('admin'), async (req: Request, res: Response) => {
    try {
        if (!req.params.chapterId) {
            return res.status(400).json({ error: 'Chapter ID is required' });
        }

        const chapterId = req.params.chapterId;
        if (!chapterId) {
            return res.status(400).json({ error: 'Invalid chapter ID' });
        }

        const chapter = await db.Chapters.findByPk(chapterId);
        if (!chapter) {
            return res.status(404).json({ error: 'Chapter not found' });
        }

        const chapterPath = await resolveChapterPath(chapter.get({ plain: true }));

        if (!fs.existsSync(chapterPath)) {
            return res.status(404).json({ error: 'Chapter file not found' });
        }

        const chapterType: ChapterType = chapter.getDataValue('type');

        const externalCoverPath = await CoverPathService.getChapterCoverPath(chapterId);
        if (externalCoverPath && fs.existsSync(externalCoverPath)) {
            fs.unlinkSync(externalCoverPath);
        }

        await deleteFirstImage(chapterId, chapterPath, chapterType);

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
});

export default router;
