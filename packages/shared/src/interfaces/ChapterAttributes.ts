export type ChapterType = 'cbz' | 'folder' | 'cbt';

export const ChapterTypes: ChapterType[] = ['cbz', 'folder', 'cbt'];

export interface ChapterAttributes {
    id: string;
    manga_id: string;
    volume_number?: number | null;
    chapter_number: number;
    title?: string | null;
    release_date?: Date | null;
    file_path?: string;
    type: ChapterType;
    total_pages: number;
    cover_version: number;
    created_at?: Date;
    updated_at?: Date;
}

export interface ChapterAttributesWithProgress extends ChapterAttributes {
    current_page: number;
}

export interface ChapterPage {
    items: ChapterAttributesWithProgress[];
    total: number;
}
