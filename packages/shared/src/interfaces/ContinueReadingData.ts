import type { ContentRating } from './MangaAttributes.js';

export interface ContinueReadingData {
    manga_id: string;
    manga_title: string;
    manga_cover_version: number;
    manga_content_rating: ContentRating | null;
    chapter_id: string;
    total_pages: number;
    chapter_title: string;
    chapter_number: number;
    current_page: number;
}
