import { parentPort, workerData } from 'node:worker_threads';
import { createExtractorFromFile } from 'node-unrar-js';

export interface CbrExtractJob {
    filepath: string;
    targetPath: string;
    /** Entries to extract. Entry `names[i]` is written to `targetPath/i`. */
    names: string[];
}

const { filepath, targetPath, names } = workerData as CbrExtractJob;
const indexes = new Map(names.map((name, i) => [name, String(i)]));

const extractor = await createExtractorFromFile({
    filepath,
    targetPath,
    filenameTransform: (name) => indexes.get(name) ?? name,
});

let extracted = 0;
for (const file of extractor.extract({ files: (header) => indexes.has(header.name) }).files) {
    if (indexes.has(file.fileHeader.name)) extracted++;
}

parentPort?.postMessage(extracted);
