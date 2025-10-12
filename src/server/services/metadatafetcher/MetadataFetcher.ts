import { MangaMetadata } from '../../../common/interfaces/MetadataSevriceAttributes.js';

export abstract class MetadataFetcher {
    abstract fetchMetadata(title: string): Promise<MangaMetadata | null>;

    abstract searchMetadata(query: string): Promise<MangaMetadata[]>;

    protected normalizeTitle(title: string): string {
        return title.trim().toLowerCase().replace(/\s+/g, '');
    }
}
