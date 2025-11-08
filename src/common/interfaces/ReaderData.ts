import { ChapterAttributes } from './ChapterAttributes.js';
import { MangaAttributes } from './MangaAttributes.js';

export interface ReaderData {
    chapter: ChapterAttributes;
    manga: MangaAttributes;
    nextChapterId: string | null;
}
