import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QueryTypes, Sequelize } from 'sequelize';
import { runMigrations } from '../src/db/migrate';
import { migrations } from '../src/db/migrations/index';
import type { Migration } from '../src/db/migrations/types';
import { initModels } from '../src/db/models/index';

let dir: string;
let open: Sequelize[];

function openDb(file: string): Sequelize {
    const sequelize = new Sequelize({
        dialect: 'sqlite',
        storage: path.join(dir, file),
        logging: false,
    });
    open.push(sequelize);
    return sequelize;
}

const migrate = (sequelize: Sequelize, list?: Migration[]) =>
    runMigrations(sequelize, path.join(dir, 'data.sqlite'), list);

const select = (sequelize: Sequelize, sql: string) =>
    sequelize.query<Record<string, unknown>>(sql, { type: QueryTypes.SELECT });

const backups = () => fs.readdirSync(dir).filter((f) => f.includes('.backup-'));

async function describeSchema(sequelize: Sequelize) {
    const tables = await select(
        sequelize,
        `SELECT name FROM sqlite_master WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%' AND name != 'SequelizeMeta' ORDER BY name`
    );
    const schema: Record<string, unknown> = {};
    for (const { name } of tables) {
        const indexes = await select(
            sequelize,
            `SELECT l."unique", l.origin, l.partial,
                    (SELECT group_concat(name) FROM pragma_index_info(l.name)) AS columns
             FROM pragma_index_list('${name}') l ORDER BY columns, origin, "unique"`
        );
        schema[name as string] = {
            columns: await select(
                sequelize,
                `SELECT name, type, "notnull", dflt_value, pk
                 FROM pragma_table_info('${name}') ORDER BY name`
            ),
            foreignKeys: await select(
                sequelize,
                `SELECT "from", "table", "to", on_update, on_delete
                 FROM pragma_foreign_key_list('${name}') ORDER BY "from"`
            ),
            indexes,
        };
    }
    return schema;
}

const rebuildShelves: Migration = {
    name: '9001-rebuild-shelves',
    up: async (sequelize) => {
        await sequelize.query('CREATE TABLE Shelves_new AS SELECT * FROM Shelves');
        await sequelize.query('DROP TABLE Shelves');
        await sequelize.query(
            `CREATE TABLE Shelves (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
             is_default INTEGER, created_at DATETIME, updated_at DATETIME)`
        );
        await sequelize.query('INSERT INTO Shelves SELECT * FROM Shelves_new');
        await sequelize.query('DROP TABLE Shelves_new');
    },
};

async function seed(sequelize: Sequelize) {
    await sequelize.query(`INSERT INTO Shelves VALUES (1, 'Manga', 1, 'now', 'now')`);
    await sequelize.query(
        `INSERT INTO ShelfFolders VALUES (1, 1, '/library', 1, NULL, 'now', 'now')`
    );
}

describe('database migrations', () => {
    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkami-migrations-'));
        open = [];
    });

    afterEach(async () => {
        await Promise.all(open.map((s) => s.close()));
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('produce the schema the models expect', async () => {
        const migrated = openDb('data.sqlite');
        await migrate(migrated);

        const synced = openDb('synced.sqlite');
        initModels(synced);
        await synced.sync();

        // If this fails, a model was changed without adding a migration for it
        expect(await describeSchema(migrated)).toEqual(await describeSchema(synced));
    });

    it('create a new database without a backup and only run once', async () => {
        const sequelize = openDb('data.sqlite');
        await migrate(sequelize);
        await migrate(sequelize);

        const applied = await select(sequelize, 'SELECT name FROM SequelizeMeta');
        expect(applied.map((m) => m.name)).toEqual(migrations.map((m) => m.name));
        expect(backups()).toEqual([]);
    });

    it('adopt a database created before migrations existed', async () => {
        const sequelize = openDb('data.sqlite');
        initModels(sequelize);
        await sequelize.sync();
        await seed(sequelize);

        await migrate(sequelize);

        expect(await select(sequelize, 'SELECT * FROM ShelfFolders')).toHaveLength(1);
        expect(backups()).toHaveLength(1);
        const backup = openDb(backups()[0]);
        expect(await select(backup, 'SELECT * FROM ShelfFolders')).toHaveLength(1);
    });

    it.each([
        ['manga', 'CREATE TABLE Mangas (id INTEGER)'],
        ['provider ID', 'CREATE TABLE Series (id TEXT, title TEXT)'],
    ])('refuse a database from before the %s changes', async (_, sql) => {
        const sequelize = openDb('data.sqlite');
        await sequelize.query(sql);

        await expect(migrate(sequelize)).rejects.toThrow('cannot be upgraded');

        expect(await select(sequelize, 'SELECT * FROM SequelizeMeta')).toEqual([]);
        expect(backups()).toEqual([]);
    });

    it('keep referencing rows when a table is rebuilt', async () => {
        const sequelize = openDb('data.sqlite');
        await migrate(sequelize);
        await seed(sequelize);

        await migrate(sequelize, [...migrations, rebuildShelves]);

        expect(await select(sequelize, 'SELECT * FROM ShelfFolders')).toHaveLength(1);
        expect(await select(sequelize, 'PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
    });

    it.each([
        ['throws', 'INSERT INTO DoesNotExist VALUES (1)', 'DoesNotExist'],
        ['breaks foreign keys', 'DELETE FROM Shelves', 'broken foreign keys'],
    ])('roll everything back when a migration %s', async (_, sql, message) => {
        const sequelize = openDb('data.sqlite');
        await migrate(sequelize);
        await seed(sequelize);
        const before = await describeSchema(sequelize);

        const failing: Migration = {
            name: '9002-failing',
            up: async (s) => {
                await s.query(sql);
            },
        };
        await expect(migrate(sequelize, [...migrations, rebuildShelves, failing])).rejects.toThrow(
            message
        );

        expect(await describeSchema(sequelize)).toEqual(before);
        expect(await select(sequelize, 'SELECT * FROM Shelves')).toHaveLength(1);
        expect(await select(sequelize, 'SELECT * FROM SequelizeMeta')).toHaveLength(
            migrations.length
        );
        expect(await select(sequelize, 'PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
        expect(backups()).toEqual([]);
    });
});
