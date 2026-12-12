import logger from '../util/logging/logger.js';
import { dbPath } from '../util/paths.js';
import { sequelize } from './sequelize.js';
import { runMigrations } from './migrate.js';
import { initModels } from './models/index.js';

export let db: ReturnType<typeof initModels>;

export async function initDatabase() {
    try {
        await sequelize.authenticate();
        logger.info('Database connection has been established successfully.');
        await runMigrations(sequelize, dbPath);
        db = initModels(sequelize);
    } catch (error) {
        logger.error('Unable to initialize database:', error);
        throw error;
    }
}
