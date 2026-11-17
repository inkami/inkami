import type {
    ContentRating,
    SeriesExternalIds,
    SeriesStatus,
    SeriesType,
} from './SeriesAttributes.js';

export type MetadataProvider = 'mangabaka-local' | 'mangabaka-api' | 'mangadex';
export const METADATA_PROVIDERS: MetadataProvider[] = [
    'mangabaka-local',
    'mangabaka-api',
    'mangadex',
];
export function isMetadataProvider(value: string): value is MetadataProvider {
    return METADATA_PROVIDERS.includes(value as MetadataProvider);
}

export interface SeriesMetadata {
    /** IDs of the series on the provider and any other sites the provider knows it on. */
    externalIds: SeriesExternalIds;
    title: string;
    altTitle?: string;
    description: string | null;
    tags: string[];
    coverUrl: string | null;
    author: string | null;
    artist: string | null;
    status: SeriesStatus | null;
    type: SeriesType | null;
    contentRating: ContentRating | null;
}
