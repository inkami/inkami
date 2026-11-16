import type { BookKind } from './BookAttributes.js';

export enum ScannedBookFormat {
    CBZ = 'cbz',
    CBR = 'cbr',
    CBT = 'cbt',
    PDF = 'pdf',
    Folder = 'folder',
}

export const directlySupportedBookFormats: ScannedBookFormat[] = [
    ScannedBookFormat.CBZ,
    ScannedBookFormat.CBR,
    ScannedBookFormat.Folder,
    ScannedBookFormat.CBT,
];

export const SCANNABLE_BOOK_FORMATS_REGEX = /\.(cbz|cbr|cbt|zip|rar|tar)$/i;

export interface ScannedLibrary {
    series: ScannedSeries[];
}

export interface ScannedSeries {
    path: string;
    name: string;
    coverPath: string | null;
    books: ScannedBook[];
}

export interface ScannedBook {
    name: string;
    path: string;
    format: ScannedBookFormat;
    kind: BookKind;
    volumeNumber?: number;
    chapterStart?: number;
    chapterEnd?: number;
    totalPages: number;
    /** Absolute path of a pre-rendered cover created by the Go scanner. */
    coverPath?: string;
}
