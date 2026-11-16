import { BookFormat } from '@inkami/shared/interfaces/BookAttributes';
import fs from 'fs';
import path from 'path';
import os from 'os';
import unzipper from 'unzipper';
import { ZipArchive } from 'archiver';
import { IMAGE_RE } from '../util/imageIdentifier.js';

export async function deleteFirstImage(
    bookId: string,
    bookPath: string,
    bookFormat: BookFormat
): Promise<void> {
    switch (bookFormat) {
        case 'cbz': {
            await deleteFirstCbzImage(bookPath, bookId);
            break;
        }
        case 'folder': {
            await deleteFirstFolderImage(bookPath);
            break;
        }
        default: {
            throw new Error(
                `Unsupported book format: ${bookFormat}. Only CBZ and FOLDER are supported.`
            );
        }
    }
}

async function deleteFirstCbzImage(bookPath: string, bookId: string) {
    const tempDir = path.join(os.tmpdir(), `book-${bookId}-${Date.now()}`);
    await fs.promises.mkdir(tempDir, { recursive: true });

    await unzipper.Open.file(bookPath).then((d) =>
        Promise.all(
            d.files.map((file) => {
                return new Promise<void>((resolve, reject) => {
                    const outPath = path.join(tempDir, file.path);

                    fs.promises
                        .mkdir(path.dirname(outPath), { recursive: true })
                        .then(() => {
                            const writeStream = fs.createWriteStream(outPath);
                            file.stream()
                                .pipe(writeStream)
                                .on('finish', resolve)
                                .on('error', reject);
                        })
                        .catch(reject);
                });
            })
        )
    );

    const files = await fs.promises.readdir(tempDir);
    const imageFiles = files.filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f));
    if (imageFiles.length === 0) {
        throw new Error('No image files found in the CBZ.');
    }

    imageFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    await fs.promises.unlink(path.join(tempDir, imageFiles[0]));

    const output = fs.createWriteStream(bookPath);
    const archive = new ZipArchive({ zlib: { level: 9 } });
    const written = new Promise<void>((resolve, reject) => {
        output.on('close', resolve);
        output.on('error', reject);
        archive.on('error', reject);
    });
    archive.pipe(output);

    for (const file of imageFiles.slice(1)) {
        archive.file(path.join(tempDir, file), { name: file });
    }

    await archive.finalize();
    await written;
}

async function deleteFirstFolderImage(bookPath: string) {
    const files = await fs.promises.readdir(bookPath);
    const imageFiles = files.filter((file) => IMAGE_RE.test(file));

    if (imageFiles.length === 0) {
        throw new Error('No image files found in the book folder.');
    }

    const firstImageFile = imageFiles[0];
    await fs.promises.unlink(path.join(bookPath, firstImageFile));
}
