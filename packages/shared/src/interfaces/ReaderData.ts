import type { BookAttributes } from './BookAttributes.js';
import type { MangaAttributes } from './MangaAttributes.js';

export interface ReaderData {
    book: BookAttributes;
    manga: MangaAttributes;
    nextBookId: string | null;
}
