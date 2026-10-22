import { parseBookFileName } from '../src/services/scans/bookNameParser.js';

const testFiles = [
    'Naruto_v01_c001.cbz',
    'Bleach Vol.2 Ch.10.rar',
    'OnePiece 012.zip',
    'ChainsawMan v02c013.pdf',
    'AttackOnTitan - Chapter 050.cbz',
    'Berserk 001.5.cbr',
    'Berserk v03 c010-018.cbz',
    'OshiNoKo - Special Omake.zip',
    '7DeadlySins v01 ch01.cbz',
    'Series Vol.5.rar',
    '2.5 Dimensional Seduction v01 (2022) (Digital) (1r0n).cbz',
];

const results = testFiles.map((file) => {
    const { kind, volumeNumber, chapterStart, chapterEnd } = parseBookFileName(file);
    return {
        'Test Name': file,
        Kind: kind,
        VolNum: volumeNumber ?? '-',
        Chapters: chapterStart === undefined ? '-' : `${chapterStart}–${chapterEnd}`,
    };
});

console.table(results);
