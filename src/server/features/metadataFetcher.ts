import logger from "../util/logging/logger.js";
import pkg from "../../../package.json" assert { type: "json" };
import { ContentRating } from "../../common/interfaces/MangaAttributes.js";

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

export async function fetchMetadata(
    title: string
): Promise<MangaMetadata | null> {
    const contentRatings = ["safe", "suggestive", "erotica", "pornographic"];
    const contentRatingParams = contentRatings
        .map((r) => `contentRating[]=${r}`)
        .join("&");

    const apiUrl = `https://api.mangadex.org/manga?title=${encodeURIComponent(
        title
    )}&${contentRatingParams}&includes[]=author&includes[]=artist`;

    logger.debug(`Fetching metadata for title: ${title} from ${apiUrl}`);

    try {
        const response = await fetch(apiUrl, {
            headers: {
                "Content-Type": "application/json",
                "User-Agent": `Inkami/${pkg.version} (Self-Hosted; +https://github.com/KartoffelChipss/inkami)`,
            },
        });

        if (!response.ok)
            throw new Error(`HTTP error! status: ${response.status}`);

        const data = await response.json();
        if (!data.data || data.data.length === 0) return null;

        const normalizedInput = title.trim().toLowerCase();

        const exactMatch = data.data.find((manga: any) => {
            const mainTitle =
                manga.attributes.title["en"] ||
                manga.attributes.title["de"] ||
                "";
            if (mainTitle.trim().toLowerCase() === normalizedInput) {
                return true;
            }
            return manga.attributes.altTitles.some((alt: any) =>
                Object.values(alt).some(
                    (altTitle) =>
                        typeof altTitle === "string" &&
                        altTitle.trim().toLowerCase() === normalizedInput
                )
            );
        });

        const manga = exactMatch || data.data[0]; // fallback to first if no exact match

        const tags: string[] = manga.attributes.tags.map(
            (tag: any) => tag.attributes.name["en"] || tag.attributes.name["de"]
        );

        const coverArt = manga.relationships.find(
            (rel: any) => rel.type === "cover_art"
        );
        const coverUrl = coverArt
            ? `https://uploads.mangadex.org/covers/${manga.id}/${coverArt.id}`
            : null;

        const authorRel = manga.relationships.find(
            (rel: any) => rel.type === "author"
        );
        const artistRel = manga.relationships.find(
            (rel: any) => rel.type === "artist"
        );

        return {
            mangadexId: manga.id,
            title: manga.attributes.title["en"] || manga.attributes.title["de"],
            description:
                manga.attributes.description["en"] ||
                manga.attributes.description["de"] ||
                null,
            tags: tags || [],
            coverUrl,
            author: authorRel?.attributes?.name || null,
            artist: artistRel?.attributes?.name || null,
            status: manga.attributes.status || null,
            contentRating: manga.attributes.contentRating || null,
        } as MangaMetadata;
    } catch (error) {
        logger.error("Failed to fetch metadata:", error);
        throw new Error(
            `Failed to fetch metadata for "${title}": ${
                error instanceof Error ? error.message : String(error)
            }`
        );
    }
}
