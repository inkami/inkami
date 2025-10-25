import fs from 'node:fs/promises';
import { createExtractorFromData } from 'node-unrar-js';
import { fileTypeFromBuffer } from 'file-type';
import { IMAGE_RE } from '../../util/imageIdentifier.js';

const toArrayBuffer = (buf: Buffer): ArrayBuffer =>
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;

export async function extractImagesFromCbr(filepath: string): Promise<string[] | null> {
    const data = await fs.readFile(filepath);
    const extractor = await createExtractorFromData({ data: toArrayBuffer(data) });

    const extracted = extractor.extract({
        files: (fh) => IMAGE_RE.test(fh.name) && !fh.flags.directory,
    });

    const verified: string[] = [];
    for (const f of extracted.files) {
        const bytes = f.extraction;
        if (!bytes) continue;
        const t = await fileTypeFromBuffer(Buffer.from(bytes));
        if (t && t.mime.startsWith('image/')) {
            verified.push(f.fileHeader.name);
        }
    }

    if (verified.length === 0) return null;
    verified.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return verified;
}
