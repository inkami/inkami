export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';

export type JobPhase =
    | 'enumerating'
    | 'scanning'
    | 'converting'
    | 'renaming'
    | 'metadata'
    | 'downloading-db'
    | 'writing'
    | 'finalizing'
    | 'idle';

export type JobKind = 'fullscan' | 'mangaScan';

export interface Job {
    id: number;
    kind: JobKind;
    status: JobStatus;
    phase: JobPhase;
    progress: number;
    totalManga?: number;
    scannedManga?: number;
    totalBooks?: number;
    scannedBooks?: number;
    fetchedMetadata?: number;
    savedBooks?: number;
    totalBooksToRename?: number;
    renamedBooks?: number;
    createdAt: number;
    startedAt?: number;
    updatedAt: number;
    finishedAt?: number;
    userId?: number;
    error?: string;
    /** Set on manga scans. */
    mangaId?: string | number;
    mangaTitle?: string;
}

export interface ScanReporter {
    onEnumerated?(totalManga: number): void;
    onScanStep?(scannedManga: number, totalManga: number, scannedBooks: number): void;
}

export interface SaveReporter {
    onMetadataStep?(done: number, total: number): void;
    onWriteStep?(saved: number, total: number): void;
}

export interface MangaSaveReporter {
    onWriteStep?(saved: number, total: number): void;
}

export interface RenameReporter {
    onRenameEnumerated?: (total: number) => void;
    onRenameStep?: (done: number, total: number) => void;
}

export interface ConversionReporter {
    onConversionEnumerated?: (total: number) => void;
    onConversionStep?: (done: number, total: number) => void;
}
