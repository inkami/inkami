import type { MetadataProvider } from './MetadataSevriceAttributes.js';

export interface ServerSettings {
    concurrencyLimit: number;
    saveChapterCoversSeparately: boolean;
    convertUnsupportedToCbz: boolean;
    deleteOriginalAfterConversion: boolean;
    renameZipToCbz: boolean;
    skipImageValidationDuringScan?: boolean;
    metadataFetchConcurrency?: number;
    allowUserRegistration: boolean;
    createOptimisedMangaCovers: boolean;
    metadataProviders: MetadataProvider[];
    serverName: string;
    setupCompleted: boolean;
}
