import express, { Request, Response } from 'express';
import logger from '../../../../util/logging/logger.js';
import { body } from 'express-validator';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { requireRole } from '../../../../middleware/requireRole.js';
import { db } from '../../../../db/initDatabase.js';
import path from 'path';
import { CONFIG_PATH } from '../../../../util/env.js';
import { findVisibleSeries } from '../../../../services/access.js';
import { resolveSeriesPath } from '../../../../services/shelves.js';
import fs from 'fs';
import sharp from 'sharp';
import { guessMimeType } from '../../../../util/guessMimeType.js';
import { COVER_MAX_AGE, handleConditionalGet } from '../../../../util/httpCache.js';
import multer from 'multer';
import fsPromises from 'fs/promises';
import {
    SERIES_COVER_HEIGHT,
    SERIES_COVER_WIDTH,
    SHARP_QUALITY,
} from '../../../../util/optimisedCoverConstants.js';
import { IMAGE_RE } from '../../../../util/imageIdentifier.js';
import { CoverPathService } from '../../../../services/CoverPathService.js';
import { downloadSeriesCover } from '../../../../services/downloadCover.js';
import { HttpError } from '../../../../util/HttpError.js';

const router = express.Router({ mergeParams: true });

/**
 * @openapi
 * /series/{seriesId}/cover:
 *   get:
 *     summary: Get series cover image
 *     description: Retrieve the cover image for a specific series. Can convert to JPEG using ?format=jpeg
 *     tags: [Series]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         description: The ID of the series to retrieve the cover for.
 *         schema:
 *           type: string
 *       - in: query
 *         name: format
 *         required: false
 *         description: Convert image to specified format (e.g., jpeg)
 *         schema:
 *           type: string
 *           enum: [jpeg]
 *     responses:
 *       '200':
 *         description: Successful response with the cover image.
 *         content:
 *           image/*:
 *             schema:
 *               type: string
 *               format: binary
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(true), async (req, res) => {
    const seriesId = req.params.seriesId;
    const format = req.query.format as string | undefined;

    if (seriesId === undefined) {
        return res.status(400).json({ error: 'Series ID is required' });
    }
    if (typeof seriesId !== 'string') {
        return res.status(400).json({ error: 'Series ID must be a string' });
    }

    try {
        const series = await findVisibleSeries((req as any).user, seriesId);
        if (!series) return res.status(404).json({ error: 'Series not found' });
        const seriesDir = await resolveSeriesPath(series.get({ plain: true }));

        let coverFilePath = null;

        let entries = await fsPromises.readdir(seriesDir, {
            withFileTypes: true,
        });
        entries = entries.filter((e) => !e.name.startsWith('.'));
        const coverEntry = entries.find(
            (e) => e.isFile() && !e.name.startsWith('.') && IMAGE_RE.test(e.name)
        );
        if (coverEntry) coverFilePath = path.join(seriesDir, coverEntry.name);

        const overrideCoverPath = await CoverPathService.getSeriesCoverPath(seriesId);
        if (fs.existsSync(overrideCoverPath) && fs.statSync(overrideCoverPath).isFile()) {
            coverFilePath = overrideCoverPath;
        }

        if (!coverFilePath) {
            return res.status(404).json({ error: 'Cover not found' });
        }

        if (!fs.existsSync(coverFilePath) && !fs.statSync(coverFilePath).isDirectory()) {
            return res.status(404).json({ error: 'Cover not found' });
        }

        if (await handleConditionalGet(req, res, coverFilePath, COVER_MAX_AGE, format ?? '')) {
            return;
        }

        if (format === 'jpeg') {
            const imageBuffer = await sharp(coverFilePath).jpeg().toBuffer();
            res.set('Content-Type', 'image/jpeg');
            return res.send(imageBuffer);
        }

        // Custom file sending, because express's res.sendFile sometimes fails especially with certain file names
        const fileStream = fs.createReadStream(coverFilePath);
        res.setHeader('Content-Type', guessMimeType(coverFilePath));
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
        logger.error('Error fetching series cover:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

const seriesCoverStorage = multer.diskStorage({
    destination: (_, __, cb) => cb(null, path.join(CONFIG_PATH, 'temp')),
    filename: (_, file, cb) => {
        const currentTimeName = Date.now().toString();
        const ext = path.extname(file.originalname);
        const base = path.basename(file.originalname, ext).replace(/\s+/g, '-');
        cb(null, `${base}-${currentTimeName}${ext}`);
    },
});

const seriesCoverUpload = multer({
    storage: seriesCoverStorage,
    fileFilter: (_, file, cb) => {
        const ok =
            /^(image\/jpeg|image\/png|image\/webp|image\/gif|image\/bmp|image\/svg\+xml)$/.test(
                file.mimetype
            );
        if (!ok) return cb(null, false);
        cb(null, true);
    },
    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB file size limit
    },
});

/**
 * @openapi
 * /series/{seriesId}/cover:
 *   patch:
 *     summary: Update series cover image
 *     description: Update the cover image for a specific series.
 *     tags: [Series]
 *     parameters:
 *       - in: path
 *         name: seriesId
 *         required: true
 *         description: The ID of the series to update the cover for.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               cover:
 *                 type: string
 *                 format: binary
 *                 description: The new cover image file.
 *     responses:
 *       '204':
 *         description: Cover updated successfully
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '404':
 *         $ref: '#/components/responses/404'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.patch(
    '/',
    authenticate(),
    requireRole('admin'),
    (req: Request, res: Response, next: express.NextFunction) => {
        const contentType = req.get('content-type') || '';
        logger.warn('Content-Type for cover upload:', contentType);
        if (contentType.includes('multipart/form-data')) {
            seriesCoverUpload.single('cover')(req, res, next);
        } else {
            next();
        }
    },
    [body('cover_url').optional().isString().trim()],
    async (req: Request, res: Response) => {
        try {
            const seriesId = req.params.seriesId;
            const fileName = req.file ? req.file.filename : null;
            const coverUrl = req.body.cover_url;

            if (seriesId === undefined) {
                return res.status(400).json({ error: 'Series ID is required' });
            }
            if (typeof seriesId !== 'string') {
                return res.status(400).json({ error: 'Series ID must be a string' });
            }

            if (!fileName && !coverUrl) {
                return res.status(400).json({ error: 'No valid cover image uploaded' });
            }

            if (fileName && coverUrl) {
                return res.status(400).json({
                    error: 'Provide either a file upload or a cover URL, not both',
                });
            }

            logger.debug('Updating cover for series ID: ' + seriesId);

            const series = await db.Series.findByPk(seriesId);
            if (!series) return res.status(404).json({ error: 'Series not found' });

            if (fileName) {
                const overrideCoverPath = await CoverPathService.getSeriesCoverPath(seriesId);
                if (fs.existsSync(overrideCoverPath)) await fsPromises.unlink(overrideCoverPath);

                await sharp(path.join(CONFIG_PATH, 'temp', fileName))
                    .resize(SERIES_COVER_WIDTH, SERIES_COVER_HEIGHT, {
                        fit: 'cover',
                        position: 'centre',
                    })
                    .webp({ quality: SHARP_QUALITY })
                    .toFile(overrideCoverPath);

                await fsPromises.unlink(path.join(CONFIG_PATH, 'temp', fileName));

                await series.update({
                    cover_version: (series.getDataValue('cover_version') || 0) + 1,
                });

                res.status(204).send();
                return;
            }

            if (coverUrl) {
                try {
                    await downloadSeriesCover(coverUrl, seriesId);

                    await series.update({
                        cover_version: (series.getDataValue('cover_version') || 0) + 1,
                    });

                    res.status(204).send();
                    return;
                } catch (error) {
                    if (error instanceof HttpError) {
                        if (error.statusCode !== 400)
                            logger.error('Error downloading series cover:', error);
                        return res.status(error.statusCode).json({ error: error.message });
                    } else {
                        logger.error('Error downloading series cover:', error);
                        return res.status(500).json({ error: 'Internal Server Error' });
                    }
                }
            }
        } catch (error) {
            logger.error('Error updating series cover:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

export default router;
