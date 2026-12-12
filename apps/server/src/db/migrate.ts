import fs from 'node:fs/promises';
import path from 'node:path';
import { QueryTypes, type Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug } from 'umzug';
import logger from '../util/logging/logger.js';
import { migrations as allMigrations } from './migrations/index.js';
import type { Migration } from './migrations/types.js';

async function backupDatabase(sequelize: Sequelize, dbPath: string): Promise<string | null> {
    const tables = await sequelize.query(
        `SELECT name FROM sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'SequelizeMeta'`,
        { type: QueryTypes.SELECT }
    );
    if (tables.length === 0) return null;

    const { dir, name, ext } = path.parse(dbPath);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(dir, `${name}.backup-${timestamp}${ext}`);
    await sequelize.query('VACUUM INTO :backupPath', { replacements: { backupPath } });
    return backupPath;
}

export async function runMigrations(
    sequelize: Sequelize,
    dbPath: string,
    migrations: Migration[] = allMigrations
): Promise<void> {
    const umzug = new Umzug({
        migrations: migrations.map(({ name, up }) => ({ name, up: () => up(sequelize) })),
        storage: new SequelizeStorage({ sequelize }),
        logger: undefined,
    });

    const pending = await umzug.pending();
    if (pending.length === 0) return;

    logger.info(`Applying database migrations: ${pending.map((m) => m.name).join(', ')}`);
    const backupPath = await backupDatabase(sequelize, dbPath);
    if (backupPath) logger.info(`Database backed up to ${backupPath}`);

    await sequelize.query('PRAGMA foreign_keys = OFF');
    try {
        await sequelize.query('BEGIN IMMEDIATE');
        try {
            await umzug.up();

            const violations = await sequelize.query('PRAGMA foreign_key_check', {
                type: QueryTypes.SELECT,
            });
            if (violations.length > 0) {
                throw new Error(
                    `Migrations left ${violations.length} rows with broken foreign keys: ` +
                        JSON.stringify(violations.slice(0, 5))
                );
            }
            await sequelize.query('COMMIT');
        } catch (error) {
            await sequelize.query('ROLLBACK');
            // Nothing changed, and keeping it would add one backup per attempt in a restart loop
            if (backupPath) await fs.rm(backupPath, { force: true });
            throw error;
        }
    } finally {
        await sequelize.query('PRAGMA foreign_keys = ON');
    }
    logger.info('Database migrations applied.');
}
