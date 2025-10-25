import { ConversionReporter } from '../../../common/interfaces/Jobs.js';
import {
    directlySupportedChapterTypes,
    ScannedChapterType,
    ScannedLibrary,
} from '../../../common/interfaces/Scans.js';
import pLimit from 'p-limit';
import logger from '../../util/logging/logger.js';
import path from 'path';
import { convertRarLikeToCbz } from '../rarlikeToCbz.js';
import fs from 'fs/promises';

export async function convertIncompatibleChapters(
    scannedLibrary: ScannedLibrary,
    concurrencyLimit: number = 5,
    deleteOriginalAfterConversion: boolean,
    basePath: string,
    reporter?: ConversionReporter
): Promise<ScannedLibrary> {
    const allChapters = scannedLibrary.mangas.flatMap((m) => m.chapters);
    const incompatibleChapters = allChapters.filter(
        (ch) => !directlySupportedChapterTypes.includes(ch.type)
    );

    const total = incompatibleChapters.length;
    if (total === 0) {
        reporter?.onConversionEnumerated?.(0);
        return scannedLibrary;
    }

    reporter?.onConversionEnumerated?.(total);

    const limit = pLimit(concurrencyLimit);

    let done = 0;
    await Promise.all(
        incompatibleChapters.map((ch) =>
            limit(async () => {
                const fullPath = path.join(basePath, ch.path);

                try {
                    switch (ch.type) {
                        case ScannedChapterType.CBR: {
                            await convertRarLikeToCbz(fullPath);
                            const newRelPath = ch.path.replace(/\.(cbr|rar)$/i, '.cbz');
                            ch.path = newRelPath;
                            ch.type = ScannedChapterType.CBZ;

                            if (deleteOriginalAfterConversion) {
                                try {
                                    await fs.unlink(fullPath);
                                } catch (unlinkErr) {
                                    logger.warn(
                                        `Failed to delete original file after conversion: ${fullPath}`,
                                        unlinkErr
                                    );
                                }
                            }
                            break;
                        }

                        case ScannedChapterType.PDF:
                            // TODO: Implement PDF to CBZ conversion
                            throw new Error('PDF conversion not implemented yet');

                        default:
                            logger.warn(`Unsupported chapter type for conversion: ${ch.type}`);
                    }
                } catch (error) {
                    logger.error(`Error converting chapter ${ch.path}:`, error);
                } finally {
                    done += 1;
                    reporter?.onConversionStep?.(done, total);
                }
            })
        )
    );

    logger.info(`Converted ${done} incompatible chapters to CBZ.`);
    return scannedLibrary;
}
