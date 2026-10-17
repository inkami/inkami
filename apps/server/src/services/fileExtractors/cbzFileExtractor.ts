import { fileTypeFromBuffer } from 'file-type';
import unzipper from 'unzipper';
import { IMAGE_RE } from '../../util/imageIdentifier.js';

/**
 * @param path The path to the CBZ file from which to extract images.
 * @returns A promise that resolves to an array of image files extracted from the CBZ file, or null if no images are found.
 */
export async function extractImagesFromCbz(path: string): Promise<unzipper.File[] | null> {
    const directory = await unzipper.Open.file(path);

    // First filter by extension to reduce I/O
    const possibleImages = directory.files.filter((f) => IMAGE_RE.test(f.path));

    if (possibleImages.length === 0) return null;

    const verifiedImages: typeof directory.files = [];
    for (const f of possibleImages) {
        const buffer = await f.buffer();
        const type = await fileTypeFromBuffer(buffer);
        if (type && type.mime.startsWith('image/')) verifiedImages.push(f);
    }

    if (verifiedImages.length === 0) return null;

    verifiedImages.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));

    return verifiedImages;
}
