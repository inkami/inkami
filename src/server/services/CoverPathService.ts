import path from 'path';
import fs from 'fs';
import { coversPath } from '../util/paths.js';

export class CoverPathService {
    /**
     * Get the directory path for chapter cover images.
     * @returns The directory path for chapter cover images.
     */
    public static async getChapterCoversDirectory(): Promise<string> {
        const chapterCoversDir = path.join(coversPath, 'chapters');
        if (!fs.existsSync(chapterCoversDir)) {
            await fs.promises.mkdir(chapterCoversDir, { recursive: true });
        }
        return chapterCoversDir;
    }

    /**
     * Get the directory path for manga cover images.
     * @returns The directory path for manga cover images.
     */
    public static async getMangaCoversDirectory(): Promise<string> {
        const mangaCoversDir = path.join(coversPath, 'mangas');
        if (!fs.existsSync(mangaCoversDir)) {
            await fs.promises.mkdir(mangaCoversDir, { recursive: true });
        }
        return mangaCoversDir;
    }

    /**
     * Get the file path for a chapter cover image.
     * @param chapterId The ID of the chapter.
     * @returns The file path for the chapter cover image.
     */
    public static async getChapterCoverPath(chapterId: string | number): Promise<string> {
        const chapterCoversDir = path.join(coversPath, 'chapters');
        if (!fs.existsSync(chapterCoversDir)) {
            await fs.promises.mkdir(chapterCoversDir, { recursive: true });
        }
        return path.join(chapterCoversDir, `${chapterId}.webp`);
    }

    /**
     * Get the file path for a manga cover image.
     * @param mangaId The ID of the manga.
     * @returns The file path for the manga cover image.
     */
    public static async getMangaCoverPath(mangaId: string | number): Promise<string> {
        const mangaCoversDir = path.join(coversPath, 'mangas');
        if (!fs.existsSync(mangaCoversDir)) {
            await fs.promises.mkdir(mangaCoversDir, { recursive: true });
        }
        return path.join(mangaCoversDir, `${mangaId}.webp`);
    }
}
