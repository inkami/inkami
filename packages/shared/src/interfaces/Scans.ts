export enum ScannedChapterType {
    CBZ = 'cbz',
    CBR = 'cbr',
    CBT = 'cbt',
    PDF = 'pdf',
    Folder = 'folder',
}

export const directlySupportedChapterTypes: ScannedChapterType[] = [
    ScannedChapterType.CBZ,
    ScannedChapterType.Folder,
    ScannedChapterType.CBT,
];

export const SCANNABLE_CHAPTER_TYPES_REGEX = /\.(cbz|cbr|cbt|zip|rar|tar)$/i;

export interface ScannedLibrary {
    mangas: ScannedManga[];
}

export interface ScannedManga {
    path: string;
    name: string;
    coverPath: string | null;
    chapters: ScannedChapter[];
}

export interface ScannedChapter {
    name: string;
    path: string;
    type: ScannedChapterType;
    chapterNumber: number;
    volumeNumber?: number;
    standaloneVolume?: boolean;
    totalPages: number;
    /** Absolute path of a pre-rendered cover created by the Go scanner. */
    coverPath?: string;
}
