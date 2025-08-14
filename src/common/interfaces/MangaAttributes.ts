export interface MangaAttributes {
    id: string;
    title: string;
    display_title?: string | null;
    alt_title?: string | null;
    description?: string | null;
    tags?: string | null;
    cover?: string | null;
    author?: string | null;
    artist?: string | null;
    status?: "ongoing" | "completed" | "hiatus" | "cancelled" | null;
    created_at?: Date;
    updated_at?: Date;
}

export interface MangaWithChapterCount extends MangaAttributes {
    chapterCount: number;
}
