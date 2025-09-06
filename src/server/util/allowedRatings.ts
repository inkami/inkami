import { ContentRating, ContentRatings } from '../../common/interfaces/MangaAttributes.js';

/**
 * Get the allowed content ratings based on the user's maximum allowed rating.
 * @param maxRating The maximum content rating allowed (inclusive)
 * @returns An array of allowed content ratings
 */
export function getAllowedRatings(maxRating: ContentRating | null, isAdmin?: boolean): string[] {
    if (isAdmin) return ContentRatings;
    if (!maxRating) return [ContentRatings[0]];

    const maxIdx = ContentRatings.indexOf(maxRating);
    if (maxIdx === -1) return [ContentRatings[0]];

    return ContentRatings.slice(0, maxIdx + 1);
}
