import { describe, it, expect } from 'vitest';
import { parseBookFileName } from '../src/services/scans/bookNameParser';

// Keep this table in sync with scanner/internal/scanner/bookParse_test.go.
const cases: [string, ReturnType<typeof parseBookFileName>][] = [
    [
        'SSS-Class Revival Hunter 133 (2025) (Digital) (1r0n).cbz',
        { kind: 'chapter', chapterStart: 133, chapterEnd: 133 },
    ],
    ['Series Vol.2 Ch.5.cbz', { kind: 'chapter', volumeNumber: 2, chapterStart: 5, chapterEnd: 5 }],
    ['Some Series chapter 12.5.rar', { kind: 'chapter', chapterStart: 12.5, chapterEnd: 12.5 }],
    ['Title Vol 10.cbz', { kind: 'volume', volumeNumber: 10 }],
    ['My Series - 005.cbz', { kind: 'chapter', chapterStart: 5, chapterEnd: 5 }],
    ['NoNumbersHere.cbz', { kind: 'special' }],
    [
        'Chainsaw Man - Ch012 - Bloody Good Chainsaw.cbz',
        { kind: 'chapter', chapterStart: 12, chapterEnd: 12 },
    ],
    [
        'Solo Leveling - Vol03 Ch21.cbz',
        { kind: 'chapter', volumeNumber: 3, chapterStart: 21, chapterEnd: 21 },
    ],
    [
        'Attack on Titan v01 c003.cbz',
        { kind: 'chapter', volumeNumber: 1, chapterStart: 3, chapterEnd: 3 },
    ],
    ['Jujutsu Kaisen 0001.cbz', { kind: 'chapter', chapterStart: 1, chapterEnd: 1 }],
    [
        'Fullmetal Alchemist (2001) - Vol05 - Ch22 - Created Human.cbz',
        { kind: 'chapter', volumeNumber: 5, chapterStart: 22, chapterEnd: 22 },
    ],
    [
        'Berserk v03 c010-018.cbz',
        { kind: 'chapter', volumeNumber: 3, chapterStart: 10, chapterEnd: 18 },
    ],
    ['Berserk Ch. 10 - 18.cbz', { kind: 'chapter', chapterStart: 10, chapterEnd: 18 }],
    ['Berserk Ch. 18 - 10.cbz', { kind: 'chapter', chapterStart: 18, chapterEnd: 18 }],
    [
        '2.5 Dimensional Seduction v01 (2022) (Digital) (1r0n).cbz',
        { kind: 'volume', volumeNumber: 1 },
    ],
    ['Oshi no Ko - Oneshot.cbz', { kind: 'oneshot' }],
    ['Oshi no Ko - Special Omake.zip', { kind: 'special' }],
    ['Spy x Family Vol 3 Extra.cbz', { kind: 'special', volumeNumber: 3 }],
];

describe('parseBookFileName', () => {
    it.each(cases)('parses %s', (name, expected) => {
        expect(parseBookFileName(name)).toEqual(expected);
    });
});
