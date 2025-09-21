import unzipper from 'unzipper';
import fs from 'node:fs/promises';
import { createExtractorFromData } from 'node-unrar-js';
import { IMAGE_RE } from '../util/imageIdentifier.js';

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
