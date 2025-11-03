import { MEILISEARCH_API_KEY, MEILISEARCH_HOST } from '../util/env.js';
import logger from '../util/logging/logger.js';
import { MeiliSearch } from 'meilisearch';
import { setupMeiliIndex } from './meiliIndex.js';

export let meiliClient: MeiliSearch | null = null;

export async function initMeilisearch() {
    if (!MEILISEARCH_HOST || MEILISEARCH_HOST.length === 0) {
        logger.info('Meilisearch host not defined, skipping Meilisearch initialization.');
        return;
    }

    if (!MEILISEARCH_API_KEY || MEILISEARCH_API_KEY.length === 0) {
        logger.info('Meilisearch API key not defined, skipping Meilisearch initialization.');
        return;
    }

    const newMeiliClient = new MeiliSearch({
        host: MEILISEARCH_HOST,
        apiKey: MEILISEARCH_API_KEY,
    });

    meiliClient = newMeiliClient;

    try {
        const health = await meiliClient.health();
        if (health.status === 'available') {
            logger.info('Meilisearch is available and initialized.');
            try {
                await setupMeiliIndex();
            } catch (err) {
                logger.error('Error during Meili index setup:', err);
            }
        } else {
            logger.warn('Meilisearch is not available.');
        }
    } catch (error) {
        logger.error('Error connecting to Meilisearch:', error);
    }
}
