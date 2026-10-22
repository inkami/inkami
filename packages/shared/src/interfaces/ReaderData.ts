import type { BookAttributes } from './BookAttributes.js';
import type { SeriesAttributes } from './SeriesAttributes.js';

export interface ReaderData {
    book: BookAttributes;
    series: SeriesAttributes;
    nextBookId: string | null;
}
