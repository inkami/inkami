import unzipper from 'unzipper';
import fs from 'fs/promises';
import fsSync from 'fs';
import tar from 'tar-stream';
import { createExtractorFromData } from 'node-unrar-js';
import { IMAGE_RE } from '../../util/imageIdentifier.js';
import logger from '../../util/logging/logger.js';
import path from 'path';

/**
 * Counts pages in a CBZ file without extracting or validating image contents.
 */
export async function countPagesInCbz(path: string): Promise<number> {
    const directory = await unzipper.Open.file(path);

    const imageCount = directory.files.filter(
        (f) =>
            !f.path.endsWith('/') && // Skip directories
            IMAGE_RE.test(f.path) &&
            !f.path.includes('__MACOSX') && // Skip macOS metadata
            !f.path.startsWith('.') // Skip hidden files
    ).length;

    return imageCount;
}

/**
 * Counts pages in a CBR file without full extraction.
 */
export async function countPagesInCbr(filepath: string): Promise<number> {
    const data = await fs.readFile(filepath);
    const arrayBuffer = data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength
    ) as ArrayBuffer;

    const extractor = await createExtractorFromData({ data: arrayBuffer });

    const list = extractor.getFileList();

    const imageCount = Array.from(list.fileHeaders).filter(
        (fh) =>
            IMAGE_RE.test(fh.name) &&
            !fh.flags.directory &&
            !fh.name.includes('__MACOSX') &&
            !fh.name.startsWith('.')
    ).length;

    return imageCount;
}

/**
 * Counts pages in a CBT file without full extraction or image validation.
 */
export async function countPagesInCbt(filepath: string): Promise<number> {
    const extract = tar.extract();
    const fileStream = fsSync.createReadStream(filepath);

    let count = 0;

    const promise = new Promise<number>((resolve, reject) => {
        extract.on('entry', (header, stream, next) => {
            try {
                // Remove leading "./" if present.
                const posixName = header.name.replace(/^\.\/+/, '');
                const base = path.posix.basename(posixName);

                logger.error(header.name);

                if (
                    header.type === 'directory' ||
                    !base || // empty name after normalization
                    base.startsWith('._') || // macOS resource fork
                    base === '__MACOSX' ||
                    posixName.includes('__MACOSX') ||
                    base.startsWith('.')
                ) {
                    stream.resume();
                    return next();
                }

                if (IMAGE_RE.test(base)) count++;

                stream.resume(); // skip file contents
                return next();
            } catch (err) {
                stream.resume();
                return next(err as Error);
            }
        });

        extract.on('finish', () => resolve(count));
        extract.on('error', reject);
    });

    fileStream.pipe(extract);
    return promise;
}
