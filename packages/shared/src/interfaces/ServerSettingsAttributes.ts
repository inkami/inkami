import type { HomeRowSetting } from './HomeAttributes.js';
import type { MetadataProvider } from './MetadataSevriceAttributes.js';

export interface ServerSettings {
    concurrencyLimit: number;
    saveBookCoversSeparately: boolean;
    convertUnsupportedToCbz: boolean;
    deleteOriginalAfterConversion: boolean;
    renameZipToCbz: boolean;
    skipImageValidationDuringScan?: boolean;
    metadataFetchConcurrency?: number;
    allowUserRegistration: boolean;
    createOptimisedSeriesCovers: boolean;
    metadataProviders: MetadataProvider[];
    serverName: string;
    setupCompleted: boolean;
    homeRows: HomeRowSetting[];
}
