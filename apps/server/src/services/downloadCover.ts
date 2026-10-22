import path from 'path';
import fs from 'fs';
import fsPromises from 'fs/promises';
import { CONFIG_PATH } from '../util/env.js';
import logger from '../util/logging/logger.js';
import { pipeline } from 'stream/promises';
import { CoverPathService } from './CoverPathService.js';
import { fileTypeFromFile } from 'file-type';
import sharp from 'sharp';
import {
    SERIES_COVER_HEIGHT,
    SERIES_COVER_WIDTH,
    SHARP_QUALITY,
} from '../util/optimisedCoverConstants.js';
import { db } from '../db/initDatabase.js';
import { HttpError } from '../util/HttpError.js';

function isNodeReadable(obj: unknown): obj is NodeJS.ReadableStream {
    return !!obj && typeof (obj as any).pipe === 'function';
}

export async function downloadSeriesCover(
    coverUrl: string,
    seriesId: string | number
): Promise<void> {
    let response;
    let distFilePath;
    try {
        const series = await db.Series.findByPk(seriesId);
        if (!series) throw new HttpError('Series not found', 404);

        let url = null;
        try {
            url = new URL(coverUrl);
        } catch {
            throw new HttpError('Invalid URL', 400);
        }
        if (!['http:', 'https:'].includes(url.protocol)) {
            throw new HttpError('Invalid URL protocol', 400);
        }

        try {
            response = await fetch(url);
        } catch (err) {
            logger.debug('Fetch error for cover URL:', err);
            throw new HttpError('Failed to fetch image from URL', 400);
        }

        if (!response.ok) {
            throw new HttpError('Failed to fetch image from URL', 400);
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!contentType || !contentType.startsWith('image/')) {
            throw new HttpError('URL does not point to a valid image', 400);
        }

        distFilePath = path.join(CONFIG_PATH, 'temp', `series-cover-${Date.now().toString()}.tmp`);

        const fileStream = fs.createWriteStream(distFilePath, { flags: 'w' });

        if (isNodeReadable(response.body)) {
            await pipeline(response.body, fileStream);
        } else {
            const buffer = Buffer.from(await response.arrayBuffer());
            await fsPromises.writeFile(distFilePath, buffer);
        }

        const fileTypeResult = await fileTypeFromFile(distFilePath);
        if (!fileTypeResult || !fileTypeResult.mime.startsWith('image/')) {
            await fsPromises.unlink(distFilePath).catch(() => {});
            throw new HttpError('Downloaded file is not a valid image', 400);
        }

        const outputPath = await CoverPathService.getSeriesCoverPath(seriesId);
        if (fs.existsSync(outputPath)) {
            await fsPromises.unlink(outputPath).catch(() => {});
        }

        await sharp(distFilePath)
            .resize(SERIES_COVER_WIDTH, SERIES_COVER_HEIGHT, {
                fit: 'cover',
                position: 'centre',
            })
            .webp({ quality: SHARP_QUALITY })
            .toFile(outputPath);

        await fsPromises.unlink(distFilePath).catch(() => {});

        await series.update({
            cover_version: (series.getDataValue('cover_version') || 0) + 1,
        });
    } catch (err: any) {
        logger.error('Error processing cover image from URL:', err);
        if (distFilePath) {
            await fsPromises.unlink(distFilePath).catch(() => {});
        }
        throw new HttpError(err.message || 'Failed to process cover image', 500);
    }
}
