import logger from '../../util/logging/logger.js';
import { ContentRating } from '../../../common/interfaces/MangaAttributes.js';
import { fetchMangadexMetadata } from './mangadexMetadataFetcher.js';

export interface MangaMetadata {
    mangadexId?: string;
    title: string;
    description: string | null;
    tags: string[];
    coverUrl: string | null;
    author: string | null;
    artist: string | null;
    status: string | null;
    contentRating: ContentRating | null;
}

export async function fetchMetadata(title: string): Promise<MangaMetadata | null> {
    const mangadexMetadata = await fetchMangadexMetadata(title);
    if (mangadexMetadata) {
        logger.info(`Fetched metadata from MangaDex for title "${title}"`);
        return mangadexMetadata;
    } else {
        logger.warn(`No metadata found on MangaDex for title "${title}"`);
        return null;
    }
}
