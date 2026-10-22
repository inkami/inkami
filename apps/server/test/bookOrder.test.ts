import { describe, it, expect } from 'vitest';
import { computeSortKey } from '../src/services/bookOrder';
import type { BookKind } from '@inkami/shared/interfaces/BookAttributes';

type Book = { name: string; kind: BookKind; volume_number?: number; chapter_start?: number };

const sorted = (books: Book[]) =>
    [...books].sort((a, b) => computeSortKey(a) - computeSortKey(b)).map((b) => b.name);

describe('computeSortKey', () => {
    it('orders volumes, then loose chapters, then specials', () => {
        const books: Book[] = [
            { name: 'special', kind: 'special' },
            { name: 'ch 41', kind: 'chapter', chapter_start: 41 },
            { name: 'vol 2', kind: 'volume', volume_number: 2 },
            { name: 'ch 40.5', kind: 'chapter', chapter_start: 40.5 },
            { name: 'vol 1', kind: 'volume', volume_number: 1 },
            { name: 'vol 10', kind: 'volume', volume_number: 10 },
        ];
        expect(sorted(books)).toEqual(['vol 1', 'vol 2', 'vol 10', 'ch 40.5', 'ch 41', 'special']);
    });

    it('keeps chapters inside their volume, between the volume file and its specials', () => {
        const books: Book[] = [
            { name: 'v2 c12', kind: 'chapter', volume_number: 2, chapter_start: 12 },
            { name: 'v1 c3', kind: 'chapter', volume_number: 1, chapter_start: 3 },
            { name: 'v2', kind: 'volume', volume_number: 2 },
            { name: 'v2 c10', kind: 'chapter', volume_number: 2, chapter_start: 10 },
            { name: 'v2 extra', kind: 'special', volume_number: 2 },
        ];
        expect(sorted(books)).toEqual(['v1 c3', 'v2', 'v2 c10', 'v2 c12', 'v2 extra']);
    });

    it('keeps a volume special before the next volume', () => {
        const books: Book[] = [
            { name: 'v3', kind: 'volume', volume_number: 3 },
            { name: 'v2 extra', kind: 'special', volume_number: 2 },
            { name: 'v2', kind: 'volume', volume_number: 2 },
        ];
        expect(sorted(books)).toEqual(['v2', 'v2 extra', 'v3']);
    });

    it('ignores the chapter range of volume books', () => {
        expect(computeSortKey({ kind: 'volume', volume_number: 3, chapter_start: 20 })).toBe(
            computeSortKey({ kind: 'volume', volume_number: 3 })
        );
    });
});
