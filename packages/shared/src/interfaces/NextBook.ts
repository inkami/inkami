import type { BookKind } from './BookAttributes.js';

export interface NextBookToRead {
    nextBookId: string;
    page: number;
    totalPages: number;
    kind: BookKind;
    volumeNumber: number | null;
    chapterStart: number | null;
    chapterEnd: number | null;
    title: string | null;
    readBooks: number;
    totalBooks: number;
}
