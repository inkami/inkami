export const getCoverURL = (mangaId: string, cover?: string | null) => {
    if (!cover) return `/api/mangas/${mangaId}/fallbackcover`;
    if (cover.startsWith("http")) return cover;
    if (cover.startsWith("/")) return "/data" + cover;
    return "/data/" + cover;
};
