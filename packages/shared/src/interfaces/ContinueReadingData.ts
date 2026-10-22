import type { BookKind } from './BookAttributes.js';
import type { ContentRating } from './SeriesAttributes.js';

export interface ContinueReadingData {
    series_id: string;
    series_title: string;
    series_cover_version: number;
    series_content_rating: ContentRating | null;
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
