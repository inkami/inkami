import type { TagAttributes } from './TagAttributes.js';

export type ContentRating = 'safe' | 'suggestive' | 'erotica' | 'pornographic';

export const ContentRatings: ContentRating[] = ['safe', 'suggestive', 'erotica', 'pornographic'];

export function isContentRating(value: string): value is ContentRating {
    return ContentRatings.includes(value as ContentRating);
}

export type MangaStatus = 'ongoing' | 'completed' | 'hiatus' | 'cancelled' | 'upcoming' | 'unknown';

export const MangaStatuses: MangaStatus[] = [
    'ongoing',
    'completed',
    'hiatus',
    'cancelled',
    'upcoming',
    'unknown',
];

export function isMangaStatus(value: string): value is MangaStatus {
    return MangaStatuses.includes(value as MangaStatus);
}

export type ReadingDirection = 'ltr' | 'rtl' | 'vertical';

export const ReadingDirections: ReadingDirection[] = ['ltr', 'rtl', 'vertical'];

export function isReadingDirection(value: string): value is ReadingDirection {
    return ReadingDirections.includes(value as ReadingDirection);
}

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
    cover_version: number;
    author?: string | null;
    artist?: string | null;
    status?: MangaStatus | null;
    language?: string | null;
    reading_direction?: ReadingDirection | null;
    created_at?: Date;
    updated_at?: Date;
}

export interface BookCounts {
    bookCount: number;
    /** Books that are whole volumes. */
    volumeCount: number;
    /** Books that are single chapters (or chapter ranges). */
    chapterCount: number;
}

export interface MangaWithBookCounts extends MangaAttributes, BookCounts {}

export type MangaDetails = MangaWithBookCounts;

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

export const SortableMangaAttributes = ['title', 'last_updated', 'bookCount'] as const;

export type SortableMangaAttribute = (typeof SortableMangaAttributes)[number];
