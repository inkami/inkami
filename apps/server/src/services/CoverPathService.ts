import path from 'path';
import fs from 'fs';
import { coversPath } from '../util/paths.js';

export class CoverPathService {
    /**
     * Get the directory path for book cover images.
     * @returns The directory path for book cover images.
     */
    public static async getBookCoversDirectory(): Promise<string> {
        const bookCoversDir = path.join(coversPath, 'books');
        if (!fs.existsSync(bookCoversDir)) {
            await fs.promises.mkdir(bookCoversDir, { recursive: true });
        }
        return bookCoversDir;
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
     * Get the file path for a book cover image.
     * @param bookId The ID of the book.
     * @returns The file path for the book cover image.
     */
    public static async getBookCoverPath(bookId: string | number): Promise<string> {
        return path.join(await CoverPathService.getBookCoversDirectory(), `${bookId}.webp`);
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
