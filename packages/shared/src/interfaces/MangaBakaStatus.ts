export type MangaBakaPhase = 'checking' | 'downloading' | 'verifying' | 'extracting' | 'indexing';

export interface MangaBakaStatus {
    enabled: boolean;
    available: boolean;
    downloading: boolean;
    phase?: MangaBakaPhase;
    /** 0–1 */
    progress?: number;
    error?: string;
}
