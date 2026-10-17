/**
 * @deprecated Use NextChapterToRead instead.
 */
export interface ReadingStateAttributes {
    user_id: number;
    manga_id: string;
    last_read_chapter_id?: string | null;
}

export interface NextChapterToRead {
    nextChapterId: string;
    currentPage: number;
    totalPages: number;
    chapterNumber: number;
    readChapters: number;
    totalChapters: number;
}
