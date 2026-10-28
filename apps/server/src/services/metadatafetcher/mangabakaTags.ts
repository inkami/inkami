interface MangabakaTag {
    name: string;
    is_genre?: boolean;
    is_spoiler?: boolean;
}

/**
 * MangaBaka moved genres into `tags_v2` (flagged with `is_genre`) and left `genres_v2` empty.
 * Older dumps still only carry `genres_v2`, so fall back to it.
 */
export function extractMangabakaTags(
    tagsV2: MangabakaTag[] | null | undefined,
    genresV2: MangabakaTag[] | null | undefined
): string[] {
    const genres = (tagsV2 ?? []).filter((tag) => tag.is_genre && !tag.is_spoiler);
    const source = genres.length > 0 ? genres : (genresV2 ?? []);
    return [...new Set(source.map((tag) => tag.name.trim()))];
}
