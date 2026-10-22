import type { BookKind } from '@inkami/shared/interfaces/BookAttributes';

export interface ParsedBookName {
    kind: BookKind;
    volumeNumber?: number;
    chapterStart?: number;
    chapterEnd?: number;
}

// Keep these rules in sync with scanner/internal/scanner/bookParse.go.
const NUM = String.raw`(\d+(?:\.\d+)?)`;
const RANGE_END = String.raw`(?:\s*[-–~]\s*${NUM})?`;
const COMBINED_RE = new RegExp(
    String.raw`(?:v|vol|volume)\.?\s*(\d+)\D{0,3}(?:c|ch|chapter)\.?\s*${NUM}${RANGE_END}`,
    'i'
);
const VOLUME_RE = /(?:v|vol|volume)\.?\s*(\d+)/i;
const CHAPTER_RE = new RegExp(String.raw`(?:ch|chapter)\D*${NUM}${RANGE_END}`, 'i');
const NUM_BEFORE_PAREN_RE = new RegExp(String.raw`${NUM}\s*\(`);
const TRAILING_NUM_RE = new RegExp(String.raw`${NUM}$`);
const ONESHOT_RE = /\bone[\s_-]?shot\b/i;
const SPECIAL_RE = /\b(?:special|extras?|omake|bonus)\b/i;

/**
 * Works out what a book file or folder contains from its name.
 *
 * @param name - The name of the file or folder.
 */
export function parseBookFileName(name: string): ParsedBookName {
    const baseName = name.replace(/\.(zip|rar|cbz|cbr|cbt|tar)$/i, '').trim();

    const combined = baseName.match(COMBINED_RE);
    if (combined) {
        return chapter(parseInt(combined[1], 10), combined[2], combined[3]);
    }

    const volMatch = baseName.match(VOLUME_RE);
    const volumeNumber = volMatch ? parseInt(volMatch[1], 10) : undefined;

    const chMatch = baseName.match(CHAPTER_RE);
    if (chMatch) return chapter(volumeNumber, chMatch[1], chMatch[2]);

    if (volumeNumber !== undefined) {
        return { kind: SPECIAL_RE.test(baseName) ? 'special' : 'volume', volumeNumber };
    }

    if (ONESHOT_RE.test(baseName)) return { kind: 'oneshot' };
    if (SPECIAL_RE.test(baseName)) return { kind: 'special' };

    const fallback = baseName.match(NUM_BEFORE_PAREN_RE) ?? baseName.match(TRAILING_NUM_RE);
    if (fallback) return chapter(undefined, fallback[1]);

    return { kind: 'special' };
}

function chapter(volumeNumber: number | undefined, start: string, end?: string): ParsedBookName {
    const chapterStart = parseFloat(start);
    const parsedEnd = end !== undefined ? parseFloat(end) : NaN;
    const chapterEnd = parsedEnd > chapterStart ? parsedEnd : chapterStart;
    const result: ParsedBookName = { kind: 'chapter', chapterStart, chapterEnd };
    if (volumeNumber !== undefined) result.volumeNumber = volumeNumber;
    return result;
}
