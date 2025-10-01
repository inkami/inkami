import { TagAttributes } from './TagAttributes.js';

export type ContentRating = 'safe' | 'suggestive' | 'erotica' | 'pornographic';

export const ContentRatings: ContentRating[] = ['safe', 'suggestive', 'erotica', 'pornographic'];

export type MangaStatus = 'ongoing' | 'completed' | 'hiatus' | 'cancelled';

export const MangaStatuses: MangaStatus[] = ['ongoing', 'completed', 'hiatus', 'cancelled'];

export type ReadingDirection = 'ltr' | 'rtl';

export const ReadingDirections: ReadingDirection[] = ['ltr', 'rtl'];

export interface MangaAttributes {
    id: string;
    title: string;
    display_title?: string | null;
    alt_title?: string | null;
    description?: string | null;
    /** @deprecated Use Tags instead */
    tags?: string | null;
    Tags: TagAttributes[];
    content_rating?: ContentRating | null;
    nsfw: boolean;
    cover?: string | null;
    author?: string | null;
    artist?: string | null;
    status?: MangaStatus | null;
    language?: string | null;
    reading_direction?: ReadingDirection | null;
    created_at?: Date;
    updated_at?: Date;
}

export interface MangaWithChapterCount extends MangaAttributes {
    chapterCount: number;
}

export interface MinimalMangaAttributes {
    id: string;
    title: string;
}

export const FilterableMangaAttributes = [
    'author',
    'artist',
    'status',
    'content_rating',
    'language',
    'nsfw',
] as const;

export type FilterableMangaAttribute = (typeof FilterableMangaAttributes)[number];

export const SortableMangaAttributes = ['title', 'last_updated', 'chapterCount'] as const;

export type SortableMangaAttribute = (typeof SortableMangaAttributes)[number];
