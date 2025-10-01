import { ChapterType } from './ChapterAttributes.js';
import { ContentRating } from './MangaAttributes.js';
import { TagColor } from './TagAttributes.js';

export interface TopTagStats {
    id: number;
    name: string;
    slug: string;
    color: TagColor;
    usageCount: number;
}

export interface StatsAttributes {
    totalManga: number;
    totalChapters: number;
    totalPages: number;
    mangasPerContentRating: Record<ContentRating, number>;
    chaptersPerChapterType: Record<ChapterType, number>;
    topTags: TopTagStats[];
    tagsPerColor: Record<TagColor, number>;
}
