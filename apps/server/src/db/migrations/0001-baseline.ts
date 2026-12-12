import { QueryTypes } from 'sequelize';
import type { Migration } from './types.js';

const statements = [
    `CREATE TABLE IF NOT EXISTS "Shelves" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "name" VARCHAR(255) NOT NULL UNIQUE,
        "is_default" TINYINT(1) NOT NULL DEFAULT 0,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "ShelfFolders" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "shelf_id" INTEGER NOT NULL REFERENCES "Shelves" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "path" VARCHAR(255) NOT NULL UNIQUE,
        "online" TINYINT(1) NOT NULL DEFAULT 1,
        "last_checked_at" DATETIME,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "Users" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "username" VARCHAR(255) NOT NULL UNIQUE,
        "password" VARCHAR(255) NOT NULL,
        "opds_password" VARCHAR(255),
        "role" TEXT NOT NULL DEFAULT 'user',
        "max_content_rating" TEXT NOT NULL DEFAULT 'pornographic',
        "totp_secret" VARCHAR(255),
        "totp_enabled" TINYINT(1) NOT NULL DEFAULT 0,
        "totp_backup_codes" JSON,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "UserShelves" (
        "user_id" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "shelf_id" INTEGER NOT NULL REFERENCES "Shelves" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        UNIQUE ("user_id", "shelf_id"),
        PRIMARY KEY ("user_id", "shelf_id")
    )`,
    `CREATE TABLE IF NOT EXISTS "Series" (
        "id" VARCHAR(12) UNIQUE PRIMARY KEY,
        "folder_id" INTEGER NOT NULL REFERENCES "ShelfFolders" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "title" VARCHAR(255) NOT NULL,
        "display_title" VARCHAR(255),
        "alt_title" VARCHAR(255),
        "description" TEXT,
        "tags" VARCHAR(255),
        "content_rating" TEXT,
        "nsfw" TINYINT(1) NOT NULL DEFAULT 0,
        "cover" VARCHAR(255),
        "cover_version" INTEGER NOT NULL DEFAULT 0,
        "author" VARCHAR(255),
        "artist" VARCHAR(255),
        "status" TEXT,
        "type" TEXT,
        "language" VARCHAR(255),
        "mangabaka_id" VARCHAR(255),
        "mangadex_id" VARCHAR(255),
        "anilist_id" VARCHAR(255),
        "mal_id" VARCHAR(255),
        "mangaupdates_id" VARCHAR(255),
        "kitsu_id" VARCHAR(255),
        "reading_direction" TEXT DEFAULT 'rtl',
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "series_folder_id_title" ON "Series" ("folder_id", "title")`,
    `CREATE TABLE IF NOT EXISTS "Books" (
        "id" VARCHAR(12) UNIQUE PRIMARY KEY,
        "series_id" VARCHAR(12) NOT NULL REFERENCES "Series" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "file_path" VARCHAR(255) NOT NULL,
        "format" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "volume_number" FLOAT,
        "chapter_start" FLOAT,
        "chapter_end" FLOAT,
        "sort_key" FLOAT NOT NULL,
        "title" VARCHAR(255),
        "release_date" DATETIME,
        "total_pages" INTEGER NOT NULL DEFAULT 0,
        "cover_version" INTEGER NOT NULL DEFAULT 1,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "books_series_id_sort_key" ON "Books" ("series_id", "sort_key")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "books_series_id_file_path" ON "Books" ("series_id", "file_path")`,
    `CREATE TABLE IF NOT EXISTS "RefreshTokens" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "user_id" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "token_hash" VARCHAR(255) NOT NULL UNIQUE,
        "user_agent" VARCHAR(255) NOT NULL,
        "ip" VARCHAR(255) NOT NULL,
        "issued_at" DATETIME NOT NULL,
        "expires_at" DATETIME NOT NULL,
        "parent_id" INTEGER REFERENCES "RefreshTokens" ("id"),
        "child_id" INTEGER REFERENCES "RefreshTokens" ("id"),
        "consumed_at" DATETIME,
        "revoked_at" DATETIME,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "refresh_tokens_token_hash" ON "RefreshTokens" ("token_hash")`,
    `CREATE TABLE IF NOT EXISTS "ReadProgress" (
        "user_id" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "book_id" VARCHAR(12) NOT NULL REFERENCES "Books" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "page" INTEGER DEFAULT 0,
        "locator" TEXT,
        "progression" FLOAT NOT NULL DEFAULT '0',
        "completed" TINYINT(1) NOT NULL DEFAULT 0,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL,
        PRIMARY KEY ("user_id", "book_id")
    )`,
    `CREATE TABLE IF NOT EXISTS "Activities" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "user_id" INTEGER REFERENCES "Users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        "level" VARCHAR(255) NOT NULL DEFAULT 'info',
        "name" VARCHAR(255) NOT NULL,
        "overview" VARCHAR(255),
        "type" VARCHAR(255) NOT NULL,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "activities_created_at" ON "Activities" ("created_at")`,
    `CREATE TABLE IF NOT EXISTS "ServerSettings" (
        "key" VARCHAR(255) NOT NULL PRIMARY KEY,
        "value" JSONB NOT NULL,
        "type" VARCHAR(255) NOT NULL DEFAULT 'string',
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "ApiKeys" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "user_id" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "name" VARCHAR(255) NOT NULL,
        "hashed_key" VARCHAR(255) NOT NULL,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "api_keys_hashed_key" ON "ApiKeys" ("hashed_key")`,
    `CREATE TABLE IF NOT EXISTS "Tags" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "slug" VARCHAR(255) NOT NULL UNIQUE,
        "name" VARCHAR(255) NOT NULL,
        "color" TEXT DEFAULT 'normal',
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "SeriesTags" (
        "series_id" VARCHAR(12) NOT NULL REFERENCES "Series" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "tag_id" INTEGER NOT NULL REFERENCES "Tags" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        UNIQUE ("series_id", "tag_id"),
        PRIMARY KEY ("series_id", "tag_id")
    )`,
    `CREATE TABLE IF NOT EXISTS "ReadingLists" (
        "series_id" VARCHAR(12) NOT NULL REFERENCES "Series" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "user_id" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "addedAt" DATETIME NOT NULL,
        UNIQUE ("series_id", "user_id"),
        PRIMARY KEY ("series_id", "user_id")
    )`,
    `CREATE TABLE IF NOT EXISTS "UserSettings" (
        "user_id" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "key" VARCHAR(255) NOT NULL,
        "value" JSONB NOT NULL,
        "type" VARCHAR(255) NOT NULL DEFAULT 'string',
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL,
        PRIMARY KEY ("user_id", "key")
    )`,
    `CREATE TABLE IF NOT EXISTS "Webhooks" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "name" VARCHAR(255) NOT NULL,
        "url" VARCHAR(255) NOT NULL,
        "service" VARCHAR(255) NOT NULL,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "WebhookEvents" (
        "webhook_id" INTEGER NOT NULL REFERENCES "Webhooks" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        "event_type" VARCHAR(255) NOT NULL,
        "created_at" DATETIME NOT NULL,
        "updated_at" DATETIME NOT NULL,
        PRIMARY KEY ("webhook_id", "event_type")
    )`,
    `CREATE INDEX IF NOT EXISTS "webhook_events_webhook_id" ON "WebhookEvents" ("webhook_id")`,
];

export const baseline: Migration = {
    name: '0001-baseline',
    up: async (sequelize) => {
        const outdated = await sequelize.query(
            `SELECT name FROM sqlite_master WHERE type = 'table' AND (
                name IN ('Mangas', 'Chapters')
                OR (name = 'Series' AND NOT EXISTS (
                    SELECT 1 FROM pragma_table_info('Series') WHERE name = 'kitsu_id'
                ))
            )`,
            { type: QueryTypes.SELECT }
        );
        if (outdated.length > 0) {
            throw new Error(
                'This database was created by an old development version of Inkami and cannot be upgraded. ' +
                    'Move data.sqlite out of the config folder to start with a new database.'
            );
        }

        for (const statement of statements) {
            await sequelize.query(statement);
        }
    },
};
