import type { MetadataProvider } from './MetadataSevriceAttributes.js';
import type { ServerTheme } from './ServerTheme.js';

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
    theme?: ServerTheme;
    setupCompleted: boolean;
}
