import type { ChapterAttributes } from './ChapterAttributes.js';
import type { MangaAttributes } from './MangaAttributes.js';

export interface ReaderData {
    chapter: ChapterAttributes;
    manga: MangaAttributes;
    nextChapterId: string | null;
}
