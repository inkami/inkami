import { MangaMetadata } from '../../../common/interfaces/MetadataSevriceAttributes.js';
import { VERSION } from '../../../common/version.js';
import logger from '../../util/logging/logger.js';
import { MetadataFetcher } from './MetadataFetcher.js';

export class MangadexMetadataFetcher extends MetadataFetcher {
    override async fetchMetadata(title: string): Promise<MangaMetadata | null> {
        const contentRatings = ['safe', 'suggestive', 'erotica', 'pornographic'];
        const contentRatingParams = contentRatings.map((r) => `contentRating[]=${r}`).join('&');

        const apiUrl = `https://api.mangadex.org/manga?title=${encodeURIComponent(
            title
        )}&${contentRatingParams}&includes[]=author&includes[]=artist`;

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

            console.log('Normalized Input:', normalizedInput);

            const manga = data.data.find((m: any) => {
                const attrs = m.attributes || {};

                const mainTitles = attrs.title || {};
                const mainMatches = Object.values(mainTitles).some(
                    (t: any) => typeof t === 'string' && this.normalizeTitle(t) === normalizedInput
                );
                Object.values(mainTitles).forEach((t: any) =>
                    console.log(
                        `Comparing title: "${this.normalizeTitle(t)}" -> "${this.normalizeTitle(t)}"`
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
                if (altMatches) return true;

                return false;
            });

            if (!manga) return null;

            const tags: string[] = Array.isArray(manga.attributes.tags)
                ? manga.attributes.tags.map((tag: any) => {
                      const nameObj = tag?.attributes?.name || {};
                      const firstName = Object.values(nameObj).find((v) => typeof v === 'string');
                      return (firstName as string) || 'Unknown';
                  })
                : [];

            const coverArt = manga.relationships.find((rel: any) => rel.type === 'cover_art');
            const coverUrl = coverArt
                ? `https://uploads.mangadex.org/covers/${manga.id}/${coverArt.id}`
                : null;

            const authorRel = manga.relationships.find((rel: any) => rel.type === 'author');
            const artistRel = manga.relationships.find((rel: any) => rel.type === 'artist');

            const firstMainTitle = Object.values(manga.attributes.title).find(
                (t) => typeof t === 'string'
            );

            return {
                mangadexId: manga.id,
                title: firstMainTitle || 'Unknown',
                description:
                    manga.attributes.description['en'] ||
                    manga.attributes.description['de'] ||
                    null,
                tags: tags || [],
                coverUrl,
                author: authorRel?.attributes?.name || null,
                artist: artistRel?.attributes?.name || null,
                status: manga.attributes.status || null,
                contentRating: manga.attributes.contentRating || null,
            } as MangaMetadata;
        } catch (error) {
            logger.error('Failed to fetch metadata from mangadex:', error);
            throw new Error(
                `Failed to fetch metadata for "${title}": ${
                    error instanceof Error ? error.message : String(error)
                }`
            );
        }
    }
}
