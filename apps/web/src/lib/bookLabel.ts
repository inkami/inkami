import { describeBook, type LabelledBook } from '@inkami/shared/bookLabel';
import type { TFunction } from 'i18next';
import type { BookCounts } from '@inkami/shared/interfaces/SeriesAttributes';

type Translate = TFunction<readonly string[]>;

/** Translated label like "Volume 3", "Chapter 12" or "Vol. 3 · Ch. 10–18". */
export function bookLabel(t: Translate, book: LabelledBook): string {
    const label = describeBook(book);
    switch (label.type) {
        case 'volume':
            return t('common:book_volume', { volume: label.volume });
        case 'chapter': {
            const range = label.chapterEnd != null;
            if (label.volume != null) {
                return range
                    ? t('common:book_volume_chapter_range', {
                          volume: label.volume,
                          start: label.chapter,
                          end: label.chapterEnd,
                      })
                    : t('common:book_volume_chapter', {
                          volume: label.volume,
                          chapter: label.chapter,
                      });
            }
            return range
                ? t('common:book_chapter_range', { start: label.chapter, end: label.chapterEnd })
                : t('common:book_chapter', { chapter: label.chapter });
        }
        case 'oneshot':
            return t('common:book_oneshot');
        case 'special':
            return label.volume != null
                ? t('common:book_volume_special', { volume: label.volume })
                : t('common:book_special');
    }
}

/** "2 Volumes · 30 Chapters", using the count keys of the given namespace. */
export function bookCountLabel(t: Translate, counts: BookCounts, ns: 'main' | 'series'): string {
    const count = (key: 'volume_count' | 'chapter_count', n: number) =>
        t(`${ns}:${key}${n === 1 ? '' : '_plural'}`, { count: n });

    const parts: string[] = [];
    if (counts.volumeCount > 0) parts.push(count('volume_count', counts.volumeCount));
    const chapters = counts.chapterCount || (parts.length ? 0 : counts.bookCount);
    if (chapters > 0 || parts.length === 0) parts.push(count('chapter_count', chapters));
    return parts.join(' · ');
}
