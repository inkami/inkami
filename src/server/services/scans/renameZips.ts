import fs from 'fs';
import path from 'path';
import pLimit from 'p-limit';
import logger from '../../util/logging/logger.js';
import { RenameReporter } from '../../../common/interfaces/Jobs.js';
import { ScannedChapter, ScannedLibrary } from '../../../common/interfaces/Scans.js';

/**
 * Renames all .zip files in the scanned library to .cbz.
 * @param scannedLibrary - The scanned library containing manga and chapters.
 * @param concurrencyLimit - The maximum number of concurrent rename operations.
 * @param basePath - The base path where the manga library is located.
 * @param reporter - An optional reporter for progress updates.
 * @returns The updated scanned library with renamed chapters.
 */
export async function renameZipToCbz(
    scannedLibrary: ScannedLibrary,
    concurrencyLimit: number = 5,
    basePath: string,
    reporter: RenameReporter
): Promise<ScannedLibrary> {
    const limit = pLimit(concurrencyLimit);

    type Work = {
        mangaPath: string;
        chapter: ScannedChapter;
        oldAbs: string;
        newAbs: string;
        newPath: string;
    };
    const work: Work[] = [];

    for (const manga of scannedLibrary.mangas) {
        for (const chapter of manga.chapters) {
            if (/\.zip$/i.test(chapter.path)) {
                const newPath = chapter.path.replace(/\.zip$/i, '.cbz');
                work.push({
                    mangaPath: manga.path,
                    chapter,
                    oldAbs: path.join(basePath, chapter.path),
                    newAbs: path.join(basePath, newPath),
                    newPath,
                });
            }
        }
    }

    const total = work.length;
    reporter?.onRenameEnumerated?.(total);

    if (total === 0) return scannedLibrary;

    let done = 0;
    const tasks = work.map(({ chapter, oldAbs, newAbs, newPath }) =>
        limit(async () => {
            try {
                await fs.promises.rename(oldAbs, newAbs);
                chapter.path = newPath;
                chapter.path = chapter.path.replace(/\.zip$/i, '.cbz');
            } catch (error) {
                logger.error(`Failed to rename ${chapter.name} to .cbz:`, error);
            } finally {
                done += 1;
                reporter?.onRenameStep?.(done, total);
            }
        })
    );

    await Promise.all(tasks);
    return scannedLibrary;
}
