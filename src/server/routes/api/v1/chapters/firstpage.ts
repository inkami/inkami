import express, { Request, Response } from 'express';
import logger from '../../../../util/logging/logger.js';
import { createActivity } from '../../../../services/activities.js';
import cache from '../../../../util/cache.js';
import { extractImagesFromCbz } from '../../../../services/fileExtractors/cbzFileExtractor.js';
import { CoverPathService } from '../../../../services/CoverPathService.js';
import { deleteFirstImage } from '../../../../services/deleteFirstImage.js';
import { fetchServerSettings } from '../../../../services/settings.js';
import { ChapterType } from '../../../../../common/interfaces/ChapterAttributes.js';
import { dataPath } from '../../../../util/paths.js';
import { db } from '../../../../db/initDatabase.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import path from 'path';
import fs from 'fs';

const router = express.Router({ mergeParams: true });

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
router.delete('/', authenticate(), requireRole('admin'), async (req: Request, res: Response) => {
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
});

export default router;
