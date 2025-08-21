import { ChapterType } from "../../common/interfaces/ChapterAttributes.js";
import fs from "fs";
import path from "path";
import os from "os";
import unzipper from "unzipper";
import archiver from "archiver";

export async function deleteFirstImage(
    chapterId: string,
    chapterPath: string,
    chapterType: ChapterType
): Promise<void> {
    switch (chapterType) {
        case "cbz": {
            await deleteFirstCbzImage(chapterPath, chapterId);
            break;
        }
        case "cbr": {
            throw new Error("CBR support is not implemented yet");
        }
        case "folder": {
            await deleteFirstFolderImage(chapterPath);
            break;
        }
        default: {
            throw new Error(
                `Unsupported chapter type: ${chapterType}. Only CBZ and FOLDER are supported.`
            );
        }
    }
}

async function deleteFirstCbzImage(chapterPath: string, chapterId: string) {
    const tempDir = path.join(
        os.tmpdir(),
        `chapter-${chapterId}-${Date.now()}`
    );
    await fs.promises.mkdir(tempDir, { recursive: true });

    await unzipper.Open.file(chapterPath).then((d) =>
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
                                .on("finish", resolve)
                                .on("error", reject);
                        })
                        .catch(reject);
                });
            })
        )
    );

    const files = await fs.promises.readdir(tempDir);
    const imageFiles = files.filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f));
    if (imageFiles.length === 0) {
        throw new Error("No image files found in the CBZ.");
    }

    imageFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    await fs.promises.unlink(path.join(tempDir, imageFiles[0]));

    const output = fs.createWriteStream(chapterPath);
    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.pipe(output);

    for (const file of imageFiles.slice(1)) {
        archive.file(path.join(tempDir, file), { name: file });
    }

    await archive.finalize();
}

async function deleteFirstFolderImage(chapterPath: string) {
    const files = await fs.promises.readdir(chapterPath);
    const imageFiles = files.filter((file) =>
        /\.(jpg|jpeg|png|webp)$/i.test(file)
    );

    if (imageFiles.length === 0) {
        throw new Error("No image files found in the chapter folder.");
    }

    const firstImageFile = imageFiles[0];
    await fs.promises.unlink(path.join(chapterPath, firstImageFile));
}
