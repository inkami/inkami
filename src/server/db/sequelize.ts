import { Sequelize } from 'sequelize';
import { dbPath } from '../util/paths.js';
import logger from '../util/logging/logger.js';

export const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: dbPath,
    logging: (msg) => logger.debug(`[DB] ${msg}`),
});
