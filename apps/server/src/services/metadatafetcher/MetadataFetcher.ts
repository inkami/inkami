import { SeriesMetadata } from '@inkami/shared/interfaces/MetadataSevriceAttributes';

export abstract class MetadataFetcher {
    abstract fetchMetadata(title: string): Promise<SeriesMetadata | null>;

    abstract searchMetadata(query: string): Promise<SeriesMetadata[]>;

    protected normalizeTitle(title: string): string {
        return title.trim().toLowerCase().replace(/\s+/g, '');
    }
}
