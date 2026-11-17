import { SeriesMetadata } from '@inkami/shared/interfaces/MetadataSevriceAttributes';

export abstract class MetadataFetcher {
    abstract fetchMetadata(title: string): Promise<SeriesMetadata | null>;

    abstract searchMetadata(query: string): Promise<SeriesMetadata[]>;

    protected normalizeTitle(title: string): string {
        return title.trim().toLowerCase().replace(/\s+/g, '');
    }
}

/** Turns an ID from a provider into the string stored on a series, or null when there is none. */
export function externalId(id: unknown): string | null {
    if (id === null || id === undefined) return null;
    const value = String(id).trim();
    return value === '' ? null : value;
}
