import logger from '../util/logging/logger.js';
import { meiliClient } from './meilisearch.js';
import { db } from '../db/initDatabase.js';

export const SERIES_INDEX_NAME = 'inkami_series';

export async function setupMeiliIndex() {
    if (!meiliClient) {
        logger.warn('Meilisearch client not configured. Skipping index setup.');
        return;
    }

    try {
        let index;
        try {
            index = await meiliClient.getIndex(SERIES_INDEX_NAME);
        } catch {
            index = await meiliClient.createIndex(SERIES_INDEX_NAME, { primaryKey: 'id' });
            logger.info('Created Meili index: ' + SERIES_INDEX_NAME);
        }

        await (index as any).updateSettings({
            searchableAttributes: [
                'title',
                'display_title',
                'alt_title',
                'tags',
                'description',
                'author',
                'artist',
            ],
            filterableAttributes: [
                'folder_id',
                'content_rating',
                'status',
                'type',
                'language',
                'nsfw',
                'tags',
                'author',
                'artist',
            ],
            sortableAttributes: ['bookCount', 'updated_at', 'created_at', 'display_title'],
        });

        logger.info('Applied Meili index settings for series.');

        // If the index is empty at start, we guess that meilisearch is new and run a full reindex
        try {
            const stats = await (index as any).getStats();
            const numDocs = stats?.numberOfDocuments ?? stats?.number_of_documents ?? 0;
            if (typeof numDocs === 'number' && numDocs === 0) {
                logger.info('Meili series index is empty — running full reindex.');
                await reindexAllSeries();
            }
        } catch (statErr) {
            logger.error('Could not read Meili index stats or reindex:', statErr);
        }
    } catch (error) {
        logger.error('Failed to setup Meili index:', error);
    }
}

/**
 * Build a document object suitable for Meili from a Series model instance.
 */
function buildSeriesDocument(series: any) {
    const tags = (series.Tags || []).map((t: any) => {
        if (t.name) return String(t.name).toLowerCase();
        return String(t.slug || '').toLowerCase();
    });

    const bookCount = Array.isArray(series.Books) ? series.Books.length : (series.bookCount ?? 0);

    return {
        id: series.id,
        folder_id: series.folder_id,
        title: series.title,
        display_title: series.display_title,
        alt_title: series.alt_title,
        description: series.description,
        author: series.author,
        artist: series.artist,
        tags,
        content_rating: series.content_rating,
        status: series.status,
        type: series.type,
        language: series.language,
        nsfw: !!series.nsfw,
        bookCount,
        updated_at: series.updated_at || series.updatedAt || null,
        created_at: series.created_at || series.createdAt || null,
    };
}

/**
 * Index or update a single series by id.
 */
export async function indexSeries(seriesId: number | string) {
    if (!meiliClient) return;

    try {
        const series = await db.Series.findByPk(seriesId, {
            include: [
                { model: db.Tags, through: { attributes: [] } },
                { model: db.Books, attributes: ['id'] },
            ],
        });

        if (!series) {
            const index = meiliClient.index(SERIES_INDEX_NAME);
            await index.deleteDocument(String(seriesId));
            logger.info(`Deleted missing series ${seriesId} from Meili index`);
            return;
        }

        const doc = buildSeriesDocument(series);
        const index = meiliClient.index(SERIES_INDEX_NAME);
        await index.addDocuments([doc]);
        logger.info(`Indexed series ${seriesId} in Meili`);
    } catch (error) {
        logger.error('Error indexing series in Meili:', error);
    }
}

/**
 * Remove a series document from the index.
 */
export async function deleteSeriesFromIndex(seriesId: number | string) {
    if (!meiliClient) return;
    try {
        const index = meiliClient.index(SERIES_INDEX_NAME);
        await index.deleteDocument(String(seriesId));
        logger.info(`Deleted series ${seriesId} from Meili index`);
    } catch (error) {
        logger.error('Error deleting series from Meili index:', error);
    }
}

/**
 * Reindex all series.
 */
export async function reindexAllSeries(batchSize = 500) {
    if (!meiliClient) return;

    try {
        logger.info('Starting full reindex of all series to Meili...');
        const index = meiliClient.index(SERIES_INDEX_NAME);

        let offset = 0;
        while (true) {
            const seriesList = await db.Series.findAll({
                include: [
                    { model: db.Tags, through: { attributes: [] } },
                    { model: db.Books, attributes: ['id'] },
                ],
                limit: batchSize,
                offset,
            });

            if (!seriesList || seriesList.length === 0) break;

            const docs = seriesList.map((m: any) => buildSeriesDocument(m));
            await index.addDocuments(docs);
            logger.info(`Indexed batch of ${docs.length} series to Meili (offset ${offset})`);

            offset += seriesList.length;
            if (seriesList.length < batchSize) break;
        }

        logger.info('Reindexing complete.');
    } catch (error) {
        logger.error('Error during full reindex:', error);
    }
}

export default {
    setupMeiliIndex,
    indexSeries,
    deleteSeriesFromIndex,
    reindexAllSeries,
};
