import { SeriesMetadata } from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import { VERSION } from '@inkami/shared/version';
import logger from '../../util/logging/logger.js';
import { externalId, MetadataFetcher } from './MetadataFetcher.js';
import type { SeriesType } from '@inkami/shared/interfaces/SeriesAttributes';

/** MangaDex has no series type, but the original language gives it away. */
function typeFromLanguage(language: string | undefined): SeriesType | null {
    if (!language) return null;
    if (language === 'ja') return 'manga';
    if (language === 'ko') return 'manhwa';
    if (language === 'zh' || language === 'zh-hk') return 'manhua';
    if (language === 'en') return 'oel';
    return 'other';
}

export class MangadexMetadataFetcher extends MetadataFetcher {
    override async fetchMetadata(title: string): Promise<SeriesMetadata | null> {
        const contentRatings = ['safe', 'suggestive', 'erotica', 'pornographic'];
        const contentRatingParams = contentRatings.map((r) => `contentRating[]=${r}`).join('&');

        const apiUrl = `https://api.mangadex.org/manga?title=${encodeURIComponent(
            title
        )}&${contentRatingParams}&includes[]=author&includes[]=artist&includes[]=cover_art`;

        logger.debug(`Fetching metadata for title from mangadex: ${title} from ${apiUrl}`);

        try {
            const response = await fetch(apiUrl, {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': `Inkami/${VERSION} (Self-Hosted; +https://github.com/KartoffelChipss/inkami)`,
                },
            });

            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

            const data = await response.json();
            if (!data.data || data.data.length === 0) return null;

            const normalizedInput = this.normalizeTitle(title);
            logger.debug('Normalized Input:', normalizedInput);

            const manga = data.data.find((m: any) => {
                const attrs = m.attributes || {};

                const mainTitles = attrs.title || {};
                const mainMatches = Object.values(mainTitles).some(
                    (t: any) => typeof t === 'string' && this.normalizeTitle(t) === normalizedInput
                );

                Object.values(mainTitles).forEach((t: any) =>
                    logger.debug(
                        `Comparing title: "${this.normalizeTitle(t)}" -> "${normalizedInput}"`
                    )
                );

                if (mainMatches) return true;

                const altTitles = Array.isArray(attrs.altTitles) ? attrs.altTitles : [];
                const altMatches = altTitles.some((alt: any) =>
                    Object.values(alt).some(
                        (altTitle) =>
                            typeof altTitle === 'string' &&
                            this.normalizeTitle(altTitle) === normalizedInput
                    )
                );

                return altMatches;
            });

            if (!manga) return null;

            return this.parse(manga);
        } catch (error) {
            logger.error('Failed to fetch metadata from mangadex:', error);
            throw new Error(
                `Failed to fetch metadata for "${title}": ${
                    error instanceof Error ? error.message : String(error)
                }`,
                { cause: error }
            );
        }
    }

    /**
     * Parses a single MangaDex manga object into a SeriesMetadata object.
     * @param manga - A single manga object from the MangaDex API response
     * @returns SeriesMetadata or null if invalid
     */
    private parse(manga: any): SeriesMetadata | null {
        if (!manga || !manga.attributes) return null;

        const attrs = manga.attributes;
        const relationships = Array.isArray(manga.relationships) ? manga.relationships : [];

        const tags: string[] = Array.isArray(attrs.tags)
            ? attrs.tags.map((tag: any) => {
                  const nameObj = tag?.attributes?.name || {};
                  const firstName = Object.values(nameObj).find((v) => typeof v === 'string');
                  return (firstName as string) || 'Unknown';
              })
            : [];

        const coverArt = relationships.find((rel: any) => rel.type === 'cover_art');
        const authorRel = relationships.find((rel: any) => rel.type === 'author');
        const artistRel = relationships.find((rel: any) => rel.type === 'artist');

        const coverUrl = coverArt
            ? `https://uploads.mangadex.org/covers/${manga.id}/${coverArt.attributes.fileName}`
            : null;

        // MangaDex lists the series' IDs on other sites under short keys.
        const links = attrs.links || {};

        const firstMainTitle = Object.values(attrs.title).find((t) => typeof t === 'string');

        return {
            externalIds: {
                mangadex_id: externalId(manga.id),
                anilist_id: externalId(links.al),
                mal_id: externalId(links.mal),
                mangaupdates_id: externalId(links.mu),
                kitsu_id: /^\d+$/.test(links.kt ?? '') ? links.kt : null,
            },
            title: firstMainTitle || 'Unknown',
            description: attrs.description?.['en'] || attrs.description?.['de'] || null,
            tags,
            coverUrl,
            author: authorRel?.attributes?.name || null,
            artist: artistRel?.attributes?.name || null,
            status: attrs.status || null,
            type: typeFromLanguage(attrs.originalLanguage),
            contentRating: attrs.contentRating || null,
        } as SeriesMetadata;
    }

    override async searchMetadata(query: string): Promise<SeriesMetadata[]> {
        const contentRatings = ['safe', 'suggestive', 'erotica', 'pornographic'];
        const contentRatingParams = contentRatings.map((r) => `contentRating[]=${r}`).join('&');

        const apiUrl = `https://api.mangadex.org/manga?title=${encodeURIComponent(
            query
        )}&${contentRatingParams}&includes[]=author&includes[]=artist&limit=10&includes[]=cover_art`;

        logger.debug(`Searching metadata for query from mangadex: ${query} from ${apiUrl}`);

        try {
            const response = await fetch(apiUrl, {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': `Inkami/${VERSION} (Self-Hosted; +https://github.com/KartoffelChipss/inkami)`,
                },
            });

            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

            const data = await response.json();
            if (!data.data || data.data.length === 0) return [];

            const results: SeriesMetadata[] = data.data
                .map((manga: any) => this.parse(manga))
                .filter((meta: SeriesMetadata | null) => meta !== null);

            return results;
        } catch (error) {
            logger.error('Failed to search metadata from mangadex:', error);
            throw new Error(
                `Failed to search metadata for "${query}": ${
                    error instanceof Error ? error.message : String(error)
                }`,
                { cause: error }
            );
        }
    }
}
