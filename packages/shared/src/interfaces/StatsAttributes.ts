import type { BookFormat, BookKind } from './BookAttributes.js';
import type { ContentRating } from './SeriesAttributes.js';
import type { TagColor } from './TagAttributes.js';

export interface TopTagStats {
    id: number;
    name: string;
    slug: string;
    color: TagColor;
    usageCount: number;
}

export type FsStatKey = 'library' | 'config' | string;

export interface FsStats {
    [key: FsStatKey]: {
        usedBytes: number;
        maxPossibleBytes: number;
        freeBytes: number;
        mangabakaBytes?: number;
    };
}

export interface StatsAttributes {
    totalSeries: number;
    totalBooks: number;
    totalPages: number;
    seriesPerContentRating: Record<ContentRating, number>;
    booksPerFormat: Record<BookFormat, number>;
    booksPerKind: Record<BookKind, number>;
    topTags: TopTagStats[];
    tagsPerColor: Record<TagColor, number>;
    fsStats: FsStats;
}
