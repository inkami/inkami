import type {
    ContentRating,
    SeriesStatus,
    SeriesType,
    SeriesWithBookCounts,
} from './SeriesAttributes.js';

export type HomeRowKind =
    | 'featured'
    | 'continue_reading'
    | 'reading_list'
    | 'new_for_you'
    | 'recently_updated'
    | 'popular'
    | 'recently_added'
    | 'start_new'
    | 'top_tags'
    | 'type'
    | 'shelf'
    | 'custom'
    | 'discover';

export const CustomRowSorts = [
    'title',
    'created_at',
    'latest_book',
    'bookCount',
    'random',
] as const;
export type CustomRowSort = (typeof CustomRowSorts)[number];

export const CUSTOM_ROW_MAX_LIMIT = 50;

export interface CustomRowConfig {
    title: string;
    tags?: string[];
    type?: SeriesType;
    status?: SeriesStatus;
    contentRating?: ContentRating;
    shelfId?: number;
    author?: string;
    language?: string;
    unreadOnly?: boolean;
    sortBy: CustomRowSort;
    sortOrder: 'asc' | 'desc';
    /** Defaults to 20. */
    limit?: number;
}

export interface HomeRowSetting {
    id: string;
    enabled: boolean;
    custom?: CustomRowConfig;
}

export interface HomeRow extends HomeRowSetting {
    kind: HomeRowKind;
    type?: SeriesType;
    name?: string;
    library?: Record<string, string>;
}

export interface HomeLayout {
    rows: HomeRow[];
    editable: boolean;
}

export interface HomeRowSeries extends SeriesWithBookCounts {
    newBookCount?: number;
}

export interface HomeRowData {
    items: HomeRowSeries[];
}

export interface HomeRowGroup {
    id: string;
    title: string;
    library: Record<string, string>;
    items: SeriesWithBookCounts[];
}

export interface HomeRowGroups {
    groups: HomeRowGroup[];
}

export interface DiscoverGroup {
    source: Pick<SeriesWithBookCounts, 'id' | 'title' | 'display_title'>;
    series: SeriesWithBookCounts[];
}

export interface DiscoverPage {
    items: DiscoverGroup[];
    nextOffset: number | null;
}
