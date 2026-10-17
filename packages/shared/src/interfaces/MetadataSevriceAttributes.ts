import type { ContentRating, MangaStatus } from './MangaAttributes.js';

export type MetadataProvider = 'mangabaka-local' | 'mangabaka-api' | 'mangadex';
export const METADATA_PROVIDERS: MetadataProvider[] = [
    'mangabaka-local',
    'mangabaka-api',
    'mangadex',
];
export function isMetadataProvider(value: string): value is MetadataProvider {
    return METADATA_PROVIDERS.includes(value as MetadataProvider);
}

export interface MangaMetadata {
    mangadexId?: string;
    mangabakaId?: string;
    title: string;
    altTitle?: string;
    description: string | null;
    tags: string[];
    coverUrl: string | null;
    author: string | null;
    artist: string | null;
    status: MangaStatus | null;
    contentRating: ContentRating | null;
}
