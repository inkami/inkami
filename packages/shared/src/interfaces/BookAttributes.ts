export type BookFormat = 'cbz' | 'cbr' | 'folder' | 'cbt';

export const BookFormats: BookFormat[] = ['cbz', 'cbr', 'folder', 'cbt'];

export type BookKind = 'chapter' | 'volume' | 'oneshot' | 'special';

export const BookKinds: BookKind[] = ['chapter', 'volume', 'oneshot', 'special'];

export interface BookAttributes {
    id: string;
    series_id: string;
    file_path?: string;
    format: BookFormat;
    kind: BookKind;
    volume_number?: number | null;
    chapter_start?: number | null;
    chapter_end?: number | null;
    sort_key: number;
    title?: string | null;
    release_date?: Date | null;
    total_pages: number;
    cover_version: number;
    created_at?: Date;
    updated_at?: Date;
}

export interface BookProgress {
    /** Last page read, for image based formats. */
    page: number;
    /** 0–1, how much of the book has been read. */
    progression: number;
    completed: boolean;
}

export interface BookAttributesWithProgress extends BookAttributes, BookProgress {}

export interface BookPage {
    items: BookAttributesWithProgress[];
    total: number;
}
