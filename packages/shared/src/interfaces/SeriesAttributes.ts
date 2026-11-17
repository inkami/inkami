import type { TagAttributes } from './TagAttributes.js';

export type ContentRating = 'safe' | 'suggestive' | 'erotica' | 'pornographic';

export const ContentRatings: ContentRating[] = ['safe', 'suggestive', 'erotica', 'pornographic'];

export function isContentRating(value: string): value is ContentRating {
    return ContentRatings.includes(value as ContentRating);
}

export type SeriesStatus =
    'ongoing' | 'completed' | 'hiatus' | 'cancelled' | 'upcoming' | 'unknown';

export const SeriesStatuses: SeriesStatus[] = [
    'ongoing',
    'completed',
    'hiatus',
    'cancelled',
    'upcoming',
    'unknown',
];

export function isSeriesStatus(value: string): value is SeriesStatus {
    return SeriesStatuses.includes(value as SeriesStatus);
}

export type ReadingDirection = 'ltr' | 'rtl' | 'vertical';

export const ReadingDirections: ReadingDirection[] = ['ltr', 'rtl', 'vertical'];

export function isReadingDirection(value: string): value is ReadingDirection {
    return ReadingDirections.includes(value as ReadingDirection);
}

/** What kind of work a series is. Matches MangaBaka's series types. */
export type SeriesType = 'manga' | 'manhwa' | 'manhua' | 'novel' | 'oel' | 'other';

export const SeriesTypes: SeriesType[] = ['manga', 'manhwa', 'manhua', 'novel', 'oel', 'other'];

export function isSeriesType(value: string): value is SeriesType {
    return SeriesTypes.includes(value as SeriesType);
}

/** Reading direction a new series of each type starts with. Series without a type read right to left. */
export function defaultReadingDirection(type: SeriesType | null | undefined): ReadingDirection {
    switch (type) {
        case 'manhwa':
        case 'manhua':
            return 'vertical';
        case 'novel':
        case 'oel':
        case 'other':
            return 'ltr';
        default:
            return 'rtl';
    }
}

export const SeriesExternalIdFields = [
    'mangabaka_id',
    'mangadex_id',
    'anilist_id',
    'mal_id',
    'mangaupdates_id',
    'kitsu_id',
] as const;

export type SeriesExternalIdField = (typeof SeriesExternalIdFields)[number];

export type SeriesExternalIds = Partial<Record<SeriesExternalIdField, string | null>>;

export interface SeriesAttributes extends SeriesExternalIds {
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
    status?: SeriesStatus | null;
    type?: SeriesType | null;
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

export interface SeriesWithBookCounts extends SeriesAttributes, BookCounts {}

export type SeriesDetails = SeriesWithBookCounts;

export interface MinimalSeriesAttributes {
    id: string;
    title: string;
}

export const FilterableSeriesAttributes = [
    'author',
    'artist',
    'status',
    'type',
    'content_rating',
    'language',
    'nsfw',
] as const;

export type FilterableSeriesAttribute = (typeof FilterableSeriesAttributes)[number];

export const SortableSeriesAttributes = ['title', 'last_updated', 'bookCount'] as const;

export type SortableSeriesAttribute = (typeof SortableSeriesAttributes)[number];

export const LibrarySortAttributes = [
    ...SortableSeriesAttributes,
    'created_at',
    'latest_book',
] as const;

export type LibrarySortAttribute = (typeof LibrarySortAttributes)[number];
