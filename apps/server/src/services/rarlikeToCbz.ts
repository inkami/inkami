import path from 'node:path';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { createExtractorFromData } from 'node-unrar-js';
import * as yazl from 'yazl';
import { IMAGE_RE } from '../util/imageIdentifier.js';

const METADATA_EXT_RE = /\.(xml|json)$/i;
const METADATA_BASENAMES = new Set(['comicinfo.xml', 'metadata.xml', 'metadata.json', 'info.json']);

function isMetadataFile(name: string): boolean {
    const base = path.basename(name).toLowerCase();
    if (METADATA_BASENAMES.has(base)) return true;
    return METADATA_EXT_RE.test(base);
}

function toArrayBuffer(buf: Buffer): ArrayBuffer {
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

/**
 * Convert a .cbr/.rar to .cbz
 */
export async function convertRarLikeToCbz(
    inputPath: string,
    outputPath?: string,
    {
        includeNonImages = false,
        includeMetadata = true,
    }: { includeNonImages?: boolean; includeMetadata?: boolean } = {}
): Promise<string> {
    const ext = path.extname(inputPath).toLowerCase();
    if (ext !== '.cbr' && ext !== '.rar') {
        throw new Error('Input must be a .cbr or .rar file');
    }

    const out = outputPath ?? inputPath.replace(/\.(cbr|rar)$/i, '.cbz');

    const archiveBuf = await fsp.readFile(inputPath);
    const extractor = await createExtractorFromData({ data: toArrayBuffer(archiveBuf) });

    const zip = new yazl.ZipFile();
    const outStream = fs.createWriteStream(out);
    const finished = new Promise<void>((resolve, reject) => {
        outStream.on('close', resolve);
        outStream.on('error', reject);
    });
    zip.outputStream.pipe(outStream);

    const { files } = extractor.extract({
        files: (fh) =>
            !fh.flags.directory &&
            (includeNonImages ||
                IMAGE_RE.test(fh.name) ||
                (includeMetadata && isMetadataFile(fh.name))),
    });

    for (const f of files as Iterable<{ fileHeader: { name: string }; extraction?: Uint8Array }>) {
        const bytes = f.extraction;
        if (!bytes) continue;
        const entryName = f.fileHeader.name.replace(/\\/g, '/');
        zip.addBuffer(Buffer.from(bytes), entryName);
    }

    zip.end();
    await finished;

    return out;
}
