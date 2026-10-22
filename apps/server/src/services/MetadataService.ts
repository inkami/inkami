import { MetadataProvider } from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import { MangabakaApiMetadataFetcher } from './metadatafetcher/MangabakaApiMetadataFetcher.js';
import { MangabakaDumpMetadataFetcher } from './metadatafetcher/MangabakaDumpMetadataFetcher.js';
import { MangadexMetadataFetcher } from './metadatafetcher/MangadexMetadataFetcher.js';
import logger from '../util/logging/logger.js';

/**
 * Service to manage and fetch series metadata from various providers.
 */
export class MetadataService {
    protected providers: MetadataProvider[] = [];

    constructor(providers: MetadataProvider[]) {
        this.providers = providers;
    }

    getProviders(): MetadataProvider[] {
        return this.providers;
    }

    setProviders(providers: MetadataProvider[]) {
        this.providers = providers;
    }

    private static getFetcherInstance(provider: MetadataProvider) {
        switch (provider) {
            case 'mangadex':
                return new MangadexMetadataFetcher();
            case 'mangabaka-api':
                return new MangabakaApiMetadataFetcher();
            case 'mangabaka-local':
                return new MangabakaDumpMetadataFetcher();
            default:
                throw new Error(`Unsupported metadata provider: ${provider}`);
        }
    }

    /**
     * Fetch metadata from the configured providers in order.
     * @param title The title of the series to fetch metadata for.
     * @returns The fetched metadata or null if not found.
     */
    public async fetchMetadata(title: string): Promise<any> {
        for (const provider of this.providers) {
            try {
                const fetcher = MetadataService.getFetcherInstance(provider);
                const metadata = await fetcher.fetchMetadata(title);
                if (metadata) return metadata;
            } catch (error) {
                logger.error(`Error fetching metadata from ${provider}:`, error);
            }
        }
        return null;
    }

    /**
     * Search metadata from a specific provider.
     * @param title The title of the series to search metadata for.
     * @param provider The metadata provider to use for the search.
     * @returns An array of search results.
     */
    public static async searchMetadata(query: string, provider: MetadataProvider): Promise<any[]> {
        let results: any[] = [];
        try {
            const fetcher = MetadataService.getFetcherInstance(provider);
            results = await fetcher.searchMetadata(query);
        } catch (error) {
            logger.error(`Error searching metadata from ${provider}:`, error);
        }
        return results;
    }
}
