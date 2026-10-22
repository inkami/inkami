import type { BookKind } from './interfaces/BookAttributes.js';

export interface LabelledBook {
    kind: BookKind;
    volume_number?: number | null;
    chapter_start?: number | null;
    chapter_end?: number | null;
}

/** The parts a book's label is made of, so clients can translate it. */
export type BookLabel =
    | { type: 'volume'; volume: number }
    | { type: 'chapter'; volume: number | null; chapter: number; chapterEnd: number | null }
    | { type: 'oneshot' }
    | { type: 'special'; volume: number | null };

export function describeBook(book: LabelledBook): BookLabel {
    const volume = book.volume_number ?? null;
    const start = book.chapter_start ?? null;
    const end = book.chapter_end != null && book.chapter_end !== start ? book.chapter_end : null;

    if (book.kind === 'oneshot') return { type: 'oneshot' };
    if (book.kind === 'special' || (start == null && volume == null)) {
        return { type: 'special', volume };
    }
    if (book.kind === 'volume' && volume != null) return { type: 'volume', volume };
    if (start == null) return { type: 'volume', volume: volume! };
    return { type: 'chapter', volume, chapter: start, chapterEnd: end };
}

/** English label like "Vol. 3", "Vol. 3 Ch. 12", "Ch. 10–18" or "Oneshot". */
export function formatBookLabel(book: LabelledBook): string {
    const label = describeBook(book);
    switch (label.type) {
        case 'volume':
            return `Vol. ${label.volume}`;
        case 'chapter': {
            const chapter =
                label.chapterEnd != null
                    ? `Ch. ${label.chapter}–${label.chapterEnd}`
                    : `Ch. ${label.chapter}`;
            return label.volume != null ? `Vol. ${label.volume} ${chapter}` : chapter;
        }
        case 'oneshot':
            return 'Oneshot';
        case 'special':
            return label.volume != null ? `Vol. ${label.volume} Special` : 'Special';
    }
}
