import type { BookKind } from './BookAttributes.js';
import type { ContentRating } from './MangaAttributes.js';

export interface ContinueReadingData {
    manga_id: string;
    manga_title: string;
    manga_cover_version: number;
    manga_content_rating: ContentRating | null;
    book_id: string;
    book_title: string | null;
    kind: BookKind;
    volume_number: number | null;
    chapter_start: number | null;
    chapter_end: number | null;
    total_pages: number;
    page: number;
    progression: number;
}
