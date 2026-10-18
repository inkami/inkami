import fs from 'fs';
import zlib from 'zlib';
import { fileTypeFromBuffer } from 'file-type';
import unzipper from 'unzipper';
import { IMAGE_RE } from '../../util/imageIdentifier.js';

const SNIFF_BYTES = 16 * 1024;
const SNIFF_CONCURRENCY = 16;
const CACHE_SIZE = 32;

const LOCAL_HEADER_SIZE = 30;
const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const METHOD_STORED = 0;
const METHOD_DEFLATED = 8;
const FLAG_ENCRYPTED = 0x01;

const listings = new Map<string, { key: string; images: Promise<unzipper.File[] | null> }>();

/**
 * @param path The path to the CBZ file from which to extract images.
 * @returns A promise that resolves to an array of image files extracted from the CBZ file, or null if no images are found.
 */
export async function extractImagesFromCbz(path: string): Promise<unzipper.File[] | null> {
    const stat = await fs.promises.stat(path);
    const key = `${stat.mtimeMs}:${stat.size}`;

    const cached = listings.get(path);
    if (cached?.key === key) {
        // Re-insert to mark as most recently used
        listings.delete(path);
        listings.set(path, cached);
        return cached.images;
    }

    const images = listImages(path);
    listings.set(path, { key, images });
    images.catch(() => {
        if (listings.get(path)?.images === images) listings.delete(path);
    });
    while (listings.size > CACHE_SIZE) listings.delete(listings.keys().next().value!);

    return images;
}

async function listImages(path: string): Promise<unzipper.File[] | null> {
    const directory = await unzipper.Open.file(path);

    // First filter by extension to reduce I/O
    const possibleImages = directory.files.filter((f) => IMAGE_RE.test(f.path));

    if (possibleImages.length === 0) return null;

    const handle = await fs.promises.open(path, 'r');
    let isImage: boolean[];
    try {
        isImage = await mapConcurrent(possibleImages, SNIFF_CONCURRENCY, async (f) => {
            const head = await readEntryHead(handle, f);
            const type = head && (await fileTypeFromBuffer(head));
            return !!type?.mime.startsWith('image/');
        });
    } finally {
        await handle.close();
    }

    const verifiedImages = possibleImages.filter((_, i) => isImage[i]);

    if (verifiedImages.length === 0) return null;

    verifiedImages.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));

    return verifiedImages;
}

/**
 * Reads the first bytes of an entry's contents without inflating the whole entry.
 * Returns null for entries that can't be read this way (encrypted or unknown compression).
 */
async function readEntryHead(handle: fs.promises.FileHandle, file: unzipper.File) {
    if (file.flags & FLAG_ENCRYPTED) return null;
    if (file.compressionMethod !== METHOD_STORED && file.compressionMethod !== METHOD_DEFLATED) {
        return null;
    }

    // The data offset depends on the local header's own name and extra field lengths
    const header = Buffer.alloc(LOCAL_HEADER_SIZE);
    await handle.read(header, 0, LOCAL_HEADER_SIZE, file.offsetToLocalFileHeader);
    if (header.readUInt32LE(0) !== LOCAL_HEADER_SIGNATURE) return null;
    const dataStart =
        file.offsetToLocalFileHeader +
        LOCAL_HEADER_SIZE +
        header.readUInt16LE(26) +
        header.readUInt16LE(28);

    const length = Math.min(file.compressedSize, SNIFF_BYTES);
    const data = Buffer.alloc(length);
    const { bytesRead } = await handle.read(data, 0, length, dataStart);
    const head = data.subarray(0, bytesRead);

    if (file.compressionMethod === METHOD_STORED) return head;
    try {
        return zlib.inflateRawSync(head, { finishFlush: zlib.constants.Z_SYNC_FLUSH });
    } catch {
        return null;
    }
}

async function mapConcurrent<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
    const results = new Array<R>(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await fn(items[i]);
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
}
