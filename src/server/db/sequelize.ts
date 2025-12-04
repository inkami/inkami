import { Sequelize } from 'sequelize';
import { dbPath } from '../util/paths.js';
import logger from '../util/logging/logger.js';
import { DB_QUERY_LOGGING } from '../util/env.js';

export const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: dbPath,
    logging: (msg) => DB_QUERY_LOGGING && logger.debug(`[DB] ${msg}`),
});
