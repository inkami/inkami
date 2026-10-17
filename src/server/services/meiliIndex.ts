import logger from '../util/logging/logger.js';
import { meiliClient } from './meilisearch.js';
import { db } from '../db/initDatabase.js';

export const MANGA_INDEX_NAME = 'inkami_mangas';

export async function setupMeiliIndex() {
    if (!meiliClient) {
        logger.warn('Meilisearch client not configured. Skipping index setup.');
        return;
    }

    try {
        let index;
        try {
            index = await meiliClient.getIndex(MANGA_INDEX_NAME);
        } catch {
            index = await meiliClient.createIndex(MANGA_INDEX_NAME, { primaryKey: 'id' });
            logger.info('Created Meili index: ' + MANGA_INDEX_NAME);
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
                'language',
                'nsfw',
                'tags',
                'author',
                'artist',
            ],
            sortableAttributes: ['chapterCount', 'updated_at', 'created_at', 'display_title'],
        });

        logger.info('Applied Meili index settings for mangas.');

        // If the index is empty at start, we guess that meilisearch is new and run a full reindex
        try {
            const stats = await (index as any).getStats();
            const numDocs = stats?.numberOfDocuments ?? stats?.number_of_documents ?? 0;
            if (typeof numDocs === 'number' && numDocs === 0) {
                logger.info('Meili mangas index is empty — running full reindex.');
                await reindexAllMangas();
            }
        } catch (statErr) {
            logger.error('Could not read Meili index stats or reindex:', statErr);
        }
    } catch (error) {
        logger.error('Failed to setup Meili index:', error);
    }
}

/**
 * Build a document object suitable for Meili from a Manga model instance.
 */
function buildMangaDocument(manga: any) {
    const tags = (manga.Tags || []).map((t: any) => {
        if (t.name) return String(t.name).toLowerCase();
        return String(t.slug || '').toLowerCase();
    });

    const chapterCount = Array.isArray(manga.Chapters)
        ? manga.Chapters.length
        : (manga.chapterCount ?? 0);

    return {
        id: manga.id,
        folder_id: manga.folder_id,
        title: manga.title,
        display_title: manga.display_title,
        alt_title: manga.alt_title,
        description: manga.description,
        author: manga.author,
        artist: manga.artist,
        tags,
        content_rating: manga.content_rating,
        status: manga.status,
        language: manga.language,
        nsfw: !!manga.nsfw,
        chapterCount,
        updated_at: manga.updated_at || manga.updatedAt || null,
        created_at: manga.created_at || manga.createdAt || null,
    };
}

/**
 * Index or update a single manga by id.
 */
export async function indexManga(mangaId: number | string) {
    if (!meiliClient) return;

    try {
        const manga = await db.Mangas.findByPk(mangaId, {
            include: [
                { model: db.Tags, through: { attributes: [] } },
                { model: db.Chapters, attributes: ['id'] },
            ],
        });

        if (!manga) {
            const index = meiliClient.index(MANGA_INDEX_NAME);
            await index.deleteDocument(String(mangaId));
            logger.info(`Deleted missing manga ${mangaId} from Meili index`);
            return;
        }

        const doc = buildMangaDocument(manga);
        const index = meiliClient.index(MANGA_INDEX_NAME);
        await index.addDocuments([doc]);
        logger.info(`Indexed manga ${mangaId} in Meili`);
    } catch (error) {
        logger.error('Error indexing manga in Meili:', error);
    }
}

/**
 * Remove a manga document from the index.
 */
export async function deleteMangaFromIndex(mangaId: number | string) {
    if (!meiliClient) return;
    try {
        const index = meiliClient.index(MANGA_INDEX_NAME);
        await index.deleteDocument(String(mangaId));
        logger.info(`Deleted manga ${mangaId} from Meili index`);
    } catch (error) {
        logger.error('Error deleting manga from Meili index:', error);
    }
}

/**
 * Reindex all mangas.
 */
export async function reindexAllMangas(batchSize = 500) {
    if (!meiliClient) return;

    try {
        logger.info('Starting full reindex of all mangas to Meili...');
        const index = meiliClient.index(MANGA_INDEX_NAME);

        let offset = 0;
        while (true) {
            const mangas = await db.Mangas.findAll({
                include: [
                    { model: db.Tags, through: { attributes: [] } },
                    { model: db.Chapters, attributes: ['id'] },
                ],
                limit: batchSize,
                offset,
            });

            if (!mangas || mangas.length === 0) break;

            const docs = mangas.map((m: any) => buildMangaDocument(m));
            await index.addDocuments(docs);
            logger.info(`Indexed batch of ${docs.length} mangas to Meili (offset ${offset})`);

            offset += mangas.length;
            if (mangas.length < batchSize) break;
        }

        logger.info('Reindexing complete.');
    } catch (error) {
        logger.error('Error during full reindex:', error);
    }
}

export default {
    setupMeiliIndex,
    indexManga,
    deleteMangaFromIndex,
    reindexAllMangas,
};
