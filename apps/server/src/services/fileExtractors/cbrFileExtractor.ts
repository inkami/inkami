import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import pLimit from 'p-limit';
import { createExtractorFromFile, type Extractor, type FileHeader } from 'node-unrar-js';
import { IMAGE_RE } from '../../util/imageIdentifier.js';
import { tempPath } from '../../util/paths.js';
import logger from '../../util/logging/logger.js';
import type { CbrExtractJob } from './cbrExtractWorker.js';

const CACHE_SIZE = 32;

// Solid archives are cached to a temp folder
export const solidCachePath = path.join(tempPath, 'cbr-cache');
const SOLID_CACHE_TTL_MS = 30 * 60 * 1000;
const SOLID_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const SOLID_EXTRACT_CONCURRENCY = 2;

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
    if (listing.volume) return 'multi-volume archive';
    if (listing.encrypted) return 'encrypted archive';
    return null;
}

/**
 * Extracts a single entry from a CBR. Non-solid archives seek straight to the entry.
 * Solid archives are unpacked to the cache on first read and served from there, unless
 * `useSolidCache` is false: then only the archive up to the entry is decompressed, which
 * is cheap for early pages such as the cover.
 */
export async function readCbrEntry(
    filepath: string,
    name: string,
    { useSolidCache = true }: { useSolidCache?: boolean } = {}
): Promise<Buffer> {
    if (useSolidCache) {
        const listing = await listCbrPages(filepath);
        const index = listing.pages.findIndex((page) => page.name === name);
        if (listing.solid && index !== -1) return readFromSolidCache(filepath, listing, index);
    }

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

const extracting = new Map<string, Promise<string>>();
const extractLimit = pLimit(SOLID_EXTRACT_CONCURRENCY);

async function readFromSolidCache(
    filepath: string,
    listing: CbrListing,
    index: number
): Promise<Buffer> {
    const read = async () =>
        fs.promises.readFile(path.join(await solidCacheDir(filepath, listing), String(index)));

    try {
        return await read();
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        return read();
    }
}

/**
 * The cache folder holding the unpacked pages of a solid archive, where page `i` is the
 * file named `i`. Unpacks the archive first if needed.
 */
async function solidCacheDir(filepath: string, listing: CbrListing): Promise<string> {
    const stat = await fs.promises.stat(filepath);
    const key = createHash('sha1').update(`${filepath}:${stat.mtimeMs}:${stat.size}`).digest('hex');
    const dir = path.join(solidCachePath, key);

    // Touching the folder marks it as recently used for the cleanup
    const now = new Date();
    if (
        await fs.promises.utimes(dir, now, now).then(
            () => true,
            () => false
        )
    )
        return dir;

    let pending = extracting.get(key);
    if (!pending) {
        pending = extractLimit(() => unpackSolid(filepath, listing, dir)).finally(() =>
            extracting.delete(key)
        );
        extracting.set(key, pending);
    }
    return pending;
}

async function unpackSolid(filepath: string, listing: CbrListing, dir: string): Promise<string> {
    const partial = `${dir}.partial-${process.pid}-${Date.now()}`;
    await fs.promises.mkdir(partial, { recursive: true });

    try {
        const start = Date.now();
        const job: CbrExtractJob = {
            filepath,
            targetPath: partial,
            names: listing.pages.map((page) => page.name),
        };
        const extracted = await runExtractWorker(job);
        if (extracted !== job.names.length) {
            throw new Error(`Unpacked ${extracted} of ${job.names.length} pages from ${filepath}`);
        }

        await fs.promises.rename(partial, dir).catch(async (error) => {
            if (!fs.existsSync(dir)) throw error;
            await fs.promises.rm(partial, { recursive: true, force: true });
        });
        logger.debug(`Unpacked solid archive ${filepath} in ${Date.now() - start}ms`);
        return dir;
    } catch (error) {
        await fs.promises.rm(partial, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

function runExtractWorker(job: CbrExtractJob): Promise<number> {
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL('./cbrExtractWorker.ts', import.meta.url), {
            workerData: job,
        });
        let result: number | null = null;
        worker.once('message', (extracted: number) => (result = extracted));
        worker.once('error', reject);
        worker.once('exit', (code) => {
            if (result !== null) resolve(result);
            else reject(new Error(`CBR extract worker exited with code ${code}`));
        });
    });
}

export async function cleanupSolidCache(maxAgeMs = SOLID_CACHE_TTL_MS): Promise<void> {
    const entries = await fs.promises.readdir(solidCachePath).catch(() => [] as string[]);
    const cutoff = Date.now() - maxAgeMs;

    for (const entry of entries) {
        if (extracting.has(entry.split('.')[0])) continue;
        const entryPath = path.join(solidCachePath, entry);
        try {
            const { mtimeMs } = await fs.promises.stat(entryPath);
            if (mtimeMs < cutoff) await fs.promises.rm(entryPath, { recursive: true, force: true });
        } catch (error) {
            logger.warn(`Failed to clean up ${entryPath}:`, error);
        }
    }
}

export async function startSolidCacheCleanup(): Promise<void> {
    await fs.promises.rm(solidCachePath, { recursive: true, force: true });
    setInterval(() => {
        cleanupSolidCache().catch((error) => logger.error('CBR cache cleanup failed:', error));
    }, SOLID_CLEANUP_INTERVAL_MS).unref();
}
