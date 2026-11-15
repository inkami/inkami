import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { createExtractorFromFile } from 'node-unrar-js';
import * as yazl from 'yazl';
import { IMAGE_RE } from '../util/imageIdentifier.js';

const METADATA_EXT_RE = /\.(xml|json)$/i;
const METADATA_BASENAMES = new Set(['comicinfo.xml', 'metadata.xml', 'metadata.json', 'info.json']);

function isMetadataFile(name: string): boolean {
    const base = path.basename(name).toLowerCase();
    if (METADATA_BASENAMES.has(base)) return true;
    return METADATA_EXT_RE.test(base);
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
    const partialOut = `${out}.partial`;
    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'inkami-cbr-'));

    try {
        const tempNames = new Map<string, string>();
        const extractor = await createExtractorFromFile({
            filepath: inputPath,
            targetPath: tempDir,
            filenameTransform: (name) => {
                const tempName = String(tempNames.size);
                tempNames.set(name, tempName);
                return tempName;
            },
        });

        const { files } = extractor.extract({
            files: (fh) =>
                !fh.flags.directory &&
                (includeNonImages ||
                    IMAGE_RE.test(fh.name) ||
                    (includeMetadata && isMetadataFile(fh.name))),
        });

        const entries: { tempPath: string; entryName: string }[] = [];
        for (const f of files) {
            const tempName = tempNames.get(f.fileHeader.name);
            if (tempName === undefined) continue;
            entries.push({
                tempPath: path.join(tempDir, tempName),
                entryName: f.fileHeader.name.replace(/\\/g, '/'),
            });
        }

        await writeZip(entries, partialOut);
        await fsp.rename(partialOut, out);
        return out;
    } catch (error) {
        await fsp.rm(partialOut, { force: true }).catch(() => {});
        throw error;
    } finally {
        await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}

function writeZip(entries: { tempPath: string; entryName: string }[], out: string): Promise<void> {
    return new Promise((resolve, reject) => {
        const zip = new yazl.ZipFile();
        const outStream = fs.createWriteStream(out);
        const fail = (err: Error) => {
            outStream.destroy();
            reject(err);
        };

        outStream.on('close', resolve);
        outStream.on('error', fail);
        zip.outputStream.on('error', fail);
        zip.outputStream.pipe(outStream);

        for (const { tempPath, entryName } of entries) {
            zip.addFile(tempPath, entryName);
        }
        zip.end();
    });
}
