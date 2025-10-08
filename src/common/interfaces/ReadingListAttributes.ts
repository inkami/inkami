import { MangaWithChapterCount } from './MangaAttributes.js';

export interface ReadingListDBAttributes {
    manga_id: number;
    user_id: number;
    addedAt: Date;
}

export interface ReadingListMangaAttributes extends MangaWithChapterCount {
    addedAt: Date;
}
