import { ContentRating, MangaStatus } from './MangaAttributes.js';

export type MetadataProvider = 'mangabaka-local' | 'mangabaka-api' | 'mangadex';
export const METADATA_PROVIDERS: MetadataProvider[] = [
    'mangabaka-local',
    'mangabaka-api',
    'mangadex',
];

export interface MangaMetadata {
    mangadexId?: string;
    mangabakaId?: string;
    title: string;
    description: string | null;
    tags: string[];
    coverUrl: string | null;
    author: string | null;
    artist: string | null;
    status: MangaStatus | null;
    contentRating: ContentRating | null;
}
