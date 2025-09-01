import { ChapterType } from './ChapterAttributes.js';
import { ContentRating } from './MangaAttributes.js';

export interface StatsAttributes {
    totalManga: number;
    totalChapters: number;
    totalPages: number;
    mangasPerContentRating: Record<ContentRating, number>;
    chaptersPerChapterType: Record<ChapterType, number>;
}
