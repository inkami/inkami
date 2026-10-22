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
     * Get the directory path for series cover images.
     * @returns The directory path for series cover images.
     */
    public static async getSeriesCoversDirectory(): Promise<string> {
        const seriesCoversDir = path.join(coversPath, 'series');
        if (!fs.existsSync(seriesCoversDir)) {
            await fs.promises.mkdir(seriesCoversDir, { recursive: true });
        }
        return seriesCoversDir;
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
     * Get the file path for a series cover image.
     * @param seriesId The ID of the series.
     * @returns The file path for the series cover image.
     */
    public static async getSeriesCoverPath(seriesId: string | number): Promise<string> {
        const seriesCoversDir = path.join(coversPath, 'series');
        if (!fs.existsSync(seriesCoversDir)) {
            await fs.promises.mkdir(seriesCoversDir, { recursive: true });
        }
        return path.join(seriesCoversDir, `${seriesId}.webp`);
    }
}
