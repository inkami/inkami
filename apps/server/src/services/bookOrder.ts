import type { BookKind } from '@inkami/shared/interfaces/BookAttributes';

// Each volume gets a block of VOLUME_STEP keys: the volume file at its start, chapters after
// it and the volume's specials at its end.
const VOLUME_STEP = 1e6;
const LOOSE_CHAPTERS = 1e12;
const UNNUMBERED = 2e12;

/**
 * Position of a book within its series. Books in a volume come first, ordered by volume and
 * then chapter, with the volume file itself before chapters tagged with the same volume and
 * specials of that volume after them. Chapters without a volume follow, then oneshots and
 * specials without any numbers.
 * Ties are broken by file path.
 */
export function computeSortKey(book: {
    kind: BookKind;
    volume_number?: number | null;
    chapter_start?: number | null;
}): number {
    const volume = book.volume_number ?? null;
    const chapter = book.kind === 'volume' ? null : (book.chapter_start ?? null);

    if (volume != null) {
        const inVolume =
            book.kind === 'special' ? VOLUME_STEP - 1 : chapter != null ? chapter + 1 : 0;
        return volume * VOLUME_STEP + inVolume;
    }
    if (chapter != null) return LOOSE_CHAPTERS + chapter;
    return UNNUMBERED;
}

/** Sequelize order for listing books of a series. */
export const BOOK_ORDER: [string, 'ASC'][] = [
    ['sort_key', 'ASC'],
    ['file_path', 'ASC'],
];
