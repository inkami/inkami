export type ContentRating = "safe" | "suggestive" | "erotica" | "pornographic";

export type MangaStatus = "ongoing" | "completed" | "hiatus" | "cancelled";

export interface MangaAttributes {
    id: string;
    title: string;
    display_title?: string | null;
    alt_title?: string | null;
    description?: string | null;
    tags?: string | null;
    content_rating?: ContentRating | null;
    nsfw: boolean;
    cover?: string | null;
    author?: string | null;
    artist?: string | null;
    status?: MangaStatus | null;
    created_at?: Date;
    updated_at?: Date;
}

export interface MangaWithChapterCount extends MangaAttributes {
    chapterCount: number;
}
