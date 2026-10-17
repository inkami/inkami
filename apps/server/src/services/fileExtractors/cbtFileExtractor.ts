import tar from 'tar-stream';
import fs from 'fs';
import { fileTypeFromBuffer } from 'file-type';
import { IMAGE_RE } from '../../util/imageIdentifier.js';

export async function extractImagesFromCbt(cbtPath: string) {
    const extract = tar.extract();
    const images: { path: string; buffer: Buffer }[] = [];

    const fileStream = fs.createReadStream(cbtPath);
    fileStream.pipe(extract);

    await new Promise<void>((resolve, reject) => {
        extract.on('entry', async (header, stream, next) => {
            if (IMAGE_RE.test(header.name)) {
                const chunks: Buffer[] = [];
                stream.on('data', (chunk) => chunks.push(chunk));
                stream.on('end', async () => {
                    const buffer = Buffer.concat(chunks);
                    const type = await fileTypeFromBuffer(buffer);
                    if (type?.mime.startsWith('image/')) {
                        images.push({ path: header.name, buffer });
                    }
                    next();
                });
            } else {
                stream.resume();
                next();
            }
        });

        extract.on('finish', resolve);
        extract.on('error', reject);
    });

    images.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
    return images.length ? images : null;
}
