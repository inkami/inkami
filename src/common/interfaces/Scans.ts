export enum ScannedChapterType {
    CBZ = 'cbz',
    CBR = 'cbr',
    PDF = 'pdf',
    Folder = 'folder',
}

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
}
