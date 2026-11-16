import { QueryTypes, Sequelize } from 'sequelize';
import logger from '../../util/logging/logger.js';

export const TITLE_LOOKUP_TABLE = 'inkami_title_lookup';

const PRIMARY_TITLE_COLUMNS = ['title', 'native_title', 'romanized_title'];

const SECONDARY_TITLE_COLUMNS = [
    'secondary_titles_en',
    'secondary_titles_ja',
    'secondary_titles_zh',
    'secondary_titles_es',
    'secondary_titles_fr',
    'secondary_titles_ko',
    'secondary_titles_de',
];

/**
 * Normalizes a title the same way the lookup table does (lowercase, spaces removed).
 */
export function normalizeLookupTitle(title: string): string {
    return title.trim().toLowerCase().replace(/\s+/g, '');
}

export async function hasTitleLookup(db: Sequelize): Promise<boolean> {
    const rows = await db.query(
        `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = :name`,
        { replacements: { name: TITLE_LOOKUP_TABLE }, type: QueryTypes.SELECT }
    );
    return rows.length > 0;
}

/**
 * (Re)builds the title lookup table. Runs in a transaction, so a partially built table is never visible.
 */
export async function buildTitleLookup(db: Sequelize): Promise<void> {
    const startTime = Date.now();
    logger.info('Building Mangabaka title lookup table...');

    const selects = [
        ...PRIMARY_TITLE_COLUMNS.map(
            (col) => `SELECT LOWER(REPLACE(${col}, ' ', '')), id
            FROM series
            WHERE state = 'active' AND ${col} IS NOT NULL`
        ),
        ...SECONDARY_TITLE_COLUMNS.map(
            (col) => `SELECT LOWER(REPLACE(json_extract(j.value, '$.title'), ' ', '')), s.id
            FROM series s, json_each(s.${col}) j
            WHERE s.state = 'active' AND json_extract(j.value, '$.title') IS NOT NULL`
        ),
    ];

    await db.transaction(async (transaction) => {
        await db.query(`DROP TABLE IF EXISTS ${TITLE_LOOKUP_TABLE}`, { transaction });
        await db.query(
            `CREATE TABLE ${TITLE_LOOKUP_TABLE} (norm_title TEXT NOT NULL, series_id INTEGER NOT NULL)`,
            { transaction }
        );
        await db.query(
            `INSERT INTO ${TITLE_LOOKUP_TABLE} (norm_title, series_id) ${selects.join(' UNION ')}`,
            { transaction }
        );
        await db.query(
            `CREATE INDEX ${TITLE_LOOKUP_TABLE}_norm_title ON ${TITLE_LOOKUP_TABLE} (norm_title, series_id)`,
            { transaction }
        );
    });

    logger.info(`Built Mangabaka title lookup table in ${(Date.now() - startTime) / 1000}s.`);
}

export async function copyActiveSeries(sourcePath: string, targetPath: string): Promise<void> {
    const startTime = Date.now();
    const db = new Sequelize({ dialect: 'sqlite', storage: targetPath, logging: false });

    try {
        await db.query(`ATTACH DATABASE :sourcePath AS src`, { replacements: { sourcePath } });

        const objects = await db.query<{ type: string; name: string; sql: string }>(
            `SELECT type, name, sql FROM src.sqlite_master
            WHERE type IN ('table', 'index') AND sql IS NOT NULL
                AND name NOT LIKE 'sqlite_%' AND tbl_name <> :lookup`,
            { replacements: { lookup: TITLE_LOOKUP_TABLE }, type: QueryTypes.SELECT }
        );

        await db.query('BEGIN');
        try {
            for (const table of objects.filter((o) => o.type === 'table')) {
                await db.query(table.sql);
                const where = table.name === 'series' ? ` WHERE state = 'active'` : '';
                await db.query(
                    `INSERT INTO main."${table.name}" SELECT * FROM src."${table.name}"${where}`
                );
            }
            for (const index of objects.filter((o) => o.type === 'index')) {
                await db.query(index.sql);
            }
            await db.query('COMMIT');
        } catch (error) {
            await db.query('ROLLBACK').catch(() => {});
            throw error;
        }

        await db.query('DETACH DATABASE src');
    } finally {
        await db.close();
    }

    logger.info(`Copied active Mangabaka series in ${(Date.now() - startTime) / 1000}s.`);
}

/**
 * Builds the title lookup table in the SQLite file at the given path.
 */
export async function buildTitleLookupForFile(sqlitePath: string): Promise<void> {
    const db = new Sequelize({ dialect: 'sqlite', storage: sqlitePath, logging: false });
    try {
        await buildTitleLookup(db);
    } finally {
        await db.close();
    }
}
