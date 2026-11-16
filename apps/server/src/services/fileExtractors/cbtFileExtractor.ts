import fs from 'fs';
import { Readable } from 'stream';
import { fileTypeFromBuffer } from 'file-type';
import { IMAGE_RE } from '../../util/imageIdentifier.js';

const BLOCK = 512;
const SNIFF_BYTES = 16 * 1024;
const CACHE_SIZE = 32;

export interface CbtPage {
    path: string;
    /** Byte offset of the entry's contents in the archive. */
    offset: number;
    size: number;
}

const listings = new Map<string, { key: string; pages: Promise<CbtPage[] | null> }>();

/**
 * Lists a CBT's image pages in reading order.
 */
export async function listCbtPages(cbtPath: string): Promise<CbtPage[] | null> {
    const stat = await fs.promises.stat(cbtPath);
    const key = `${stat.mtimeMs}:${stat.size}`;

    const cached = listings.get(cbtPath);
    if (cached?.key === key) {
        // Re-insert to mark as most recently used
        listings.delete(cbtPath);
        listings.set(cbtPath, cached);
        return cached.pages;
    }

    const pages = readPages(cbtPath);
    listings.set(cbtPath, { key, pages });
    pages.catch(() => {
        if (listings.get(cbtPath)?.pages === pages) listings.delete(cbtPath);
    });
    while (listings.size > CACHE_SIZE) listings.delete(listings.keys().next().value!);

    return pages;
}

/** Streams a single page from the archive. */
export function openCbtPage(cbtPath: string, page: CbtPage): Readable {
    if (page.size === 0) return Readable.from([]);
    return fs.createReadStream(cbtPath, { start: page.offset, end: page.offset + page.size - 1 });
}

async function readPages(cbtPath: string): Promise<CbtPage[] | null> {
    const handle = await fs.promises.open(cbtPath, 'r');
    try {
        const entries = await readEntries(handle);
        const candidates = entries.filter((e) => IMAGE_RE.test(e.path));

        const pages: CbtPage[] = [];
        for (const entry of candidates) {
            const head = Buffer.alloc(Math.min(entry.size, SNIFF_BYTES));
            const { bytesRead } = await handle.read(head, 0, head.length, entry.offset);
            const type = await fileTypeFromBuffer(head.subarray(0, bytesRead));
            if (type?.mime.startsWith('image/')) pages.push(entry);
        }

        if (pages.length === 0) return null;
        pages.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
        return pages;
    } finally {
        await handle.close();
    }
}

/**
 * Walks the tar headers and returns the regular files.
 */
async function readEntries(handle: fs.promises.FileHandle): Promise<CbtPage[]> {
    const { size: fileSize } = await handle.stat();
    const header = Buffer.alloc(BLOCK);
    const entries: CbtPage[] = [];

    let position = 0;
    let longName: string | null = null;
    let paxPath: string | null = null;
    let paxSize: number | null = null;

    while (position + BLOCK <= fileSize) {
        const { bytesRead } = await handle.read(header, 0, BLOCK, position);
        if (bytesRead < BLOCK || header.every((b) => b === 0)) break;

        const type = String.fromCharCode(header[156] || 0x30);
        const size = paxSize ?? readNumber(header.subarray(124, 136));
        const dataStart = position + BLOCK;
        position = dataStart + Math.ceil(size / BLOCK) * BLOCK;

        switch (type) {
            case 'L': // GNU long name for the next entry
                longName = (await readData(handle, dataStart, size)).toString('utf8');
                longName = longName.replace(/\0.*$/s, '');
                continue;
            case 'x': {
                // PAX attributes for the next entry
                const attrs = parsePax(await readData(handle, dataStart, size));
                paxPath = attrs.path ?? null;
                paxSize = attrs.size !== undefined ? Number(attrs.size) : null;
                continue;
            }
            case 'g': // global PAX attributes
            case 'K': // GNU long link name
                continue;
        }

        const name = paxPath ?? longName ?? readName(header);
        longName = paxPath = null;
        paxSize = null;

        // Regular files only ('0', '7' contiguous, or NUL in old tars)
        if (type === '0' || type === '7' || header[156] === 0) {
            entries.push({ path: name, offset: dataStart, size });
        }
    }

    return entries;
}

async function readData(handle: fs.promises.FileHandle, offset: number, size: number) {
    const data = Buffer.alloc(size);
    await handle.read(data, 0, size, offset);
    return data;
}

function readString(buf: Buffer): string {
    const end = buf.indexOf(0);
    return buf.subarray(0, end === -1 ? buf.length : end).toString('utf8');
}

function readName(header: Buffer): string {
    const name = readString(header.subarray(0, 100));
    const isUstar = header.subarray(257, 262).toString('latin1') === 'ustar';
    const prefix = isUstar ? readString(header.subarray(345, 500)) : '';
    return prefix ? `${prefix}/${name}` : name;
}

/** Tar numbers are octal text, or big-endian base-256 when the high bit is set. */
function readNumber(field: Buffer): number {
    if (field[0] & 0x80) {
        let value = field[0] & 0x7f;
        for (let i = 1; i < field.length; i++) value = value * 256 + field[i];
        return value;
    }
    const text = readString(field).trim();
    return text ? parseInt(text, 8) : 0;
}

function parsePax(data: Buffer): Record<string, string> {
    const attrs: Record<string, string> = {};
    let pos = 0;
    while (pos < data.length) {
        const space = data.indexOf(0x20, pos);
        if (space === -1) break;
        const length = parseInt(data.subarray(pos, space).toString('latin1'), 10);
        if (!length) break;
        const record = data.subarray(space + 1, pos + length - 1).toString('utf8');
        const eq = record.indexOf('=');
        if (eq !== -1) attrs[record.slice(0, eq)] = record.slice(eq + 1);
        pos += length;
    }
    return attrs;
}
