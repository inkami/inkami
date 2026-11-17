import {
    ContentRating,
    ContentRatings,
    isSeriesType,
    SeriesStatus,
} from '@inkami/shared/interfaces/SeriesAttributes';
import { SeriesMetadata } from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import { VERSION } from '@inkami/shared/version';
import logger from '../../util/logging/logger.js';
import { externalId, MetadataFetcher } from './MetadataFetcher.js';
import { extractMangabakaTags } from './mangabakaTags.js';

interface MangaResponse {
    status: number;
    pagination: Pagination;
    data: Manga[];
}

export interface Pagination {
    count: number;
    next: string | null;
    previous: string | null;
    page: number;
    limit: number;
}

interface Manga {
    id: number;
    state: string;
    merged_with: number | null;
    title: string;
    native_title?: string;
    romanized_title?: string;
    secondary_titles?: Record<string, SecondaryTitleEntry[]>;

    cover: MangaCover;
    authors?: string[];
    artists?: string[];
    description?: string;
    year?: number;
    status?: 'cancelled' | 'completed' | 'hiatus' | 'releasing' | 'unknown' | 'upcoming';
    is_licensed?: boolean;
    has_anime?: boolean;
    anime?: any | null;

    content_rating?: ContentRating;
    type?: string;
    rating?: number;
    final_volume?: string | null;
    final_chapter?: string | null;
    total_chapters?: string | null;

    links?: string[];
    publishers?: Publisher[];
    genres_v2?: GenreV2[] | null;
    genres?: string[];
    tags_v2?: TagV2[] | null;
    tags?: string[];

    last_updated_at?: string;
    relationships?: Relationships;
    source?: MangaSource;
}

interface SecondaryTitleEntry {
    type: string;
    title: string;
}

interface MangaCover {
    raw: string;
    default: string;
    small: string;
    x150: ResponsiveImageSet;
    x250: ResponsiveImageSet;
    x350: ResponsiveImageSet;
}

interface ResponsiveImageSet {
    x1: string;
    x2: string;
    x3: string;
}

interface Publisher {
    name: string;
    type: string;
    note: string | null;
}

interface GenreV2 {
    id: number;
    parent_id: number | null;
    name: string;
    name_path: string;
    description: string | null;
    is_spoiler: boolean;
    content_rating: string;
    series_count: number;
    level: number;
}

interface TagV2 extends GenreV2 {
    is_genre: boolean;
    is_explicit: boolean;
}

interface Relationships {
    alternative?: number[];
}

interface MangaSource {
    anilist?: SourceEntry;
    anime_planet?: SourceEntry;
    anime_news_network?: SourceEntry;
    kitsu?: SourceEntry;
    manga_updates?: SourceEntry;
    mangadex?: SourceEntry;
    my_anime_list?: SourceEntry;
    shikimori?: SourceEntry;
}

interface SourceEntry {
    id: number | string | null;
    rating: number | null;
}

export class MangabakaApiMetadataFetcher extends MetadataFetcher {
    override async fetchMetadata(title: string): Promise<SeriesMetadata | null> {
        let contentratingsOptions = '';
        for (const rating of ContentRatings) {
            contentratingsOptions += `&content_rating=${encodeURIComponent(rating)}`;
        }
        const apiUrl = `https://api.mangabaka.org/v1/series/search?q=${encodeURIComponent(title)}${contentratingsOptions}`;
        logger.debug(`Fetching metadata for title from Mangabaka API: ${title} from ${apiUrl}`);
        try {
            const response = await fetch(apiUrl, {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': `Inkami/${VERSION} (Self-Hosted; +https://github.com/KartoffelChipss/inkami)`,
                },
            });
            if (!response.ok)
                throw new Error('Network response was not ok: ' + response.statusText);
            const data = await response.json();
            const manga = this.findManga(data, title);
            if (!manga) return null;
            return this.parseManga(manga);
        } catch (error) {
            logger.error(`Error fetching metadata from Mangabaka API for title "${title}":`, error);
            return null;
        }
    }

    private findManga(data: MangaResponse, title: string): Manga | null {
        if (!data || !data.data || data.data.length === 0) return null;

        const normalizedInput = this.normalizeTitle(title);

        const matches = data.data.filter((manga) => {
            const mainTitle = manga.title || '';
            const romanizedTitle = manga.romanized_title || '';

            if (this.normalizeTitle(mainTitle) === normalizedInput) return true;
            if (this.normalizeTitle(romanizedTitle) === normalizedInput) return true;

            if (manga.secondary_titles) {
                for (const [, value] of Object.entries(manga.secondary_titles)) {
                    if (Array.isArray(value)) {
                        for (const entry of value) {
                            if (this.normalizeTitle(entry.title) === normalizedInput) return true;
                        }
                    }
                }
            }
        });

        // A light novel and its manga adaptation often share a title. Only image based books can
        // be read so far, so prefer anything that isn't a novel.
        return matches.find((manga) => manga.type !== 'novel') ?? matches[0] ?? null;
    }

    private mangabakaStatusToSeriesStatus(status: string): SeriesStatus | null {
        switch (status) {
            case 'releasing':
                return 'ongoing';
            case 'completed':
                return 'completed';
            case 'hiatus':
                return 'hiatus';
            case 'cancelled':
                return 'cancelled';
            case 'upcoming':
                return 'upcoming';
            case 'unknown':
            default:
                return null;
        }
    }

    private parseManga(manga: Manga): SeriesMetadata {
        const author = manga.authors && manga.authors.length > 0 ? manga.authors[0] : null;
        const artist = manga.artists && manga.artists.length > 0 ? manga.artists[0] : null;

        const status = manga.status ? this.mangabakaStatusToSeriesStatus(manga.status) : null;

        const tags = extractMangabakaTags(manga.tags_v2, manga.genres_v2);

        return {
            externalIds: {
                mangabaka_id: externalId(manga.id),
                mangadex_id: externalId(manga.source?.mangadex?.id),
                anilist_id: externalId(manga.source?.anilist?.id),
                mal_id: externalId(manga.source?.my_anime_list?.id),
                mangaupdates_id: externalId(manga.source?.manga_updates?.id),
                kitsu_id: externalId(manga.source?.kitsu?.id),
            },
            title: manga.title,
            altTitle: manga.native_title || undefined,
            description: manga.description || '',
            author,
            artist,
            coverUrl: manga?.cover?.x150?.x3 ? manga.cover.x150.x3 : null,
            type: manga.type && isSeriesType(manga.type) ? manga.type : null,
            contentRating: manga.content_rating || null,
            status,
            tags,
        };
    }

    override async searchMetadata(query: string): Promise<SeriesMetadata[]> {
        let contentratingsOptions = '';
        for (const rating of ContentRatings) {
            contentratingsOptions += `&content_rating=${encodeURIComponent(rating)}`;
        }
        const apiUrl = `https://api.mangabaka.org/v1/series/search?q=${encodeURIComponent(query)}${contentratingsOptions}`;

        logger.debug(`Searching metadata for query from Mangabaka API: ${query} from ${apiUrl}`);

        try {
            const response = await fetch(apiUrl, {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': `Inkami/${VERSION} (Self-Hosted; +https://github.com/inkami/inkami)`,
                },
            });
            if (!response.ok)
                throw new Error('Network response was not ok: ' + response.statusText);
            const data: MangaResponse = await response.json();
            return data.data
                .map((manga) => this.parseManga(manga))
                .filter((manga) => manga !== null);
        } catch (error) {
            logger.error(`Error fetching metadata from Mangabaka API for query "${query}":`, error);
            return [];
        }
    }
}
