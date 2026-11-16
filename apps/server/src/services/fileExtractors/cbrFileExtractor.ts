import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createExtractorFromFile, type Extractor, type FileHeader } from 'node-unrar-js';
import { IMAGE_RE } from '../../util/imageIdentifier.js';

const CACHE_SIZE = 32;

export interface CbrPage {
    name: string;
    /** Uncompressed size in bytes. */
    size: number;
}

export interface CbrListing {
    solid: boolean;
    volume: boolean;
    encrypted: boolean;
    /** Image entries in reading order. */
    pages: CbrPage[];
}

const listings = new Map<string, { key: string; listing: Promise<CbrListing> }>();

async function withExtractor<T>(
    options: Parameters<typeof createExtractorFromFile>[0],
    use: (extractor: Extractor) => T
): Promise<T> {
    const extractor = await createExtractorFromFile(options);
    (extractor as unknown as { unrar: { extractor: Extractor } }).unrar.extractor = extractor;
    return use(extractor);
}

function isPage(header: FileHeader): boolean {
    if (header.flags.directory || !IMAGE_RE.test(header.name)) return false;
    const name = header.name.replace(/\\/g, '/');
    return !name.includes('__MACOSX') && !path.posix.basename(name).startsWith('.');
}

/**
 * Lists a CBR's pages from its headers, without decompressing anything.
 * Cached per file until its size or modification time changes.
 */
export async function listCbrPages(filepath: string): Promise<CbrListing> {
    const stat = await fs.promises.stat(filepath);
    const key = `${stat.mtimeMs}:${stat.size}`;

    const cached = listings.get(filepath);
    if (cached?.key === key) {
        // Re-insert to mark as most recently used
        listings.delete(filepath);
        listings.set(filepath, cached);
        return cached.listing;
    }

    const listing = readListing(filepath);
    listings.set(filepath, { key, listing });
    listing.catch(() => {
        if (listings.get(filepath)?.listing === listing) listings.delete(filepath);
    });
    while (listings.size > CACHE_SIZE) listings.delete(listings.keys().next().value!);

    return listing;
}

function readListing(filepath: string): Promise<CbrListing> {
    return withExtractor({ filepath }, (extractor) => {
        const { arcHeader, fileHeaders } = extractor.getFileList();

        let encrypted = arcHeader.flags.headerEncrypted;
        const pages: CbrPage[] = [];
        for (const header of fileHeaders) {
            if (!isPage(header)) continue;
            if (header.flags.encrypted) encrypted = true;
            pages.push({ name: header.name, size: header.unpSize });
        }
        pages.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

        return {
            solid: arcHeader.flags.solid,
            volume: arcHeader.flags.volume,
            encrypted,
            pages,
        };
    });
}

/**
 * Why a CBR can't be read page by page, or null if it can.
 */
export function unsupportedCbrReason(listing: CbrListing): string | null {
    if (listing.solid) return 'solid archive';
    if (listing.volume) return 'multi-volume archive';
    if (listing.encrypted) return 'encrypted archive';
    return null;
}

/**
 * Extracts a single entry from a CBR. Non-solid archives seek straight to the entry.
 */
export async function readCbrEntry(filepath: string, name: string): Promise<Buffer> {
    const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'inkami-cbr-'));
    const outName = 'entry';

    try {
        const found = await withExtractor(
            { filepath, targetPath: tempDir, filenameTransform: () => outName },
            (extractor) => {
                let count = 0;
                for (const file of extractor.extract({ files: [name] }).files) {
                    if (file.fileHeader.name === name) count++;
                }
                return count > 0;
            }
        );
        if (!found) throw new Error(`Entry ${name} not found in ${filepath}`);

        return await fs.promises.readFile(path.join(tempDir, outName));
    } finally {
        await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}
