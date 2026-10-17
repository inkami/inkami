import fs from 'fs/promises';
import path from 'path';
import cron, { type ScheduledTask } from 'node-cron';
import { Op } from 'sequelize';
import { db } from '../db/initDatabase.js';
import logger from '../util/logging/logger.js';
import cache from '../util/cache.js';
import { deleteMangaFromIndex } from './meiliIndex.js';

export interface ShelfFolder {
    id: number;
    shelf_id: number;
    path: string;
    online: boolean;
}

let folderCache: Map<number, ShelfFolder> | null = null;
let checkTask: ScheduledTask | undefined;

async function loadFolders(): Promise<Map<number, ShelfFolder>> {
    if (folderCache) return folderCache;
    const rows = await db.ShelfFolders.findAll({ raw: true });
    folderCache = new Map(
        rows.map((r: any) => [
            r.id,
            { id: r.id, shelf_id: r.shelf_id, path: r.path, online: !!r.online },
        ])
    );
    return folderCache;
}

/** Drops the folder cache and every cached response that depends on which mangas are visible. */
export function invalidateShelfCaches() {
    folderCache = null;
    cache.del('mangas_list');
    cache.del(cache.keys().filter((k) => k.startsWith('manga:') || k.startsWith('chapter:')));
}

export async function getFolders(): Promise<ShelfFolder[]> {
    return [...(await loadFolders()).values()];
}

export async function getFolder(folderId: number): Promise<ShelfFolder | undefined> {
    return (await loadFolders()).get(folderId);
}

async function requireFolder(folderId: number): Promise<ShelfFolder> {
    const folder = await getFolder(folderId);
    if (!folder) throw new Error(`Shelf folder ${folderId} does not exist`);
    return folder;
}

/** Absolute path of a manga's directory. */
export async function resolveMangaPath(manga: { folder_id: number; title: string }) {
    const folder = await requireFolder(manga.folder_id);
    return path.join(folder.path, manga.title);
}

/**
 * Absolute path of a file stored relative to a manga's shelf folder,
 * such as a chapter's file_path or a manga's cover.
 */
export async function resolveFolderPath(folderId: number, relativePath: string) {
    const folder = await requireFolder(folderId);
    return path.join(folder.path, relativePath);
}

/** Absolute path of a chapter file or folder. */
export async function resolveChapterPath(chapter: { manga_id: string; file_path: string }) {
    const manga = await db.Mangas.findByPk(chapter.manga_id, {
        attributes: ['folder_id'],
        raw: true,
    });
    if (!manga) throw new Error(`Manga ${chapter.manga_id} does not exist`);
    return resolveFolderPath((manga as any).folder_id, chapter.file_path);
}

/**
 * Checks whether a folder is reachable and stores the result.
 * An empty folder that has mangas in the database counts as offline, since that is
 * what an unmounted network drive usually looks like.
 */
export async function checkFolder(folderId: number): Promise<boolean> {
    const folder = await requireFolder(folderId);

    let online = false;
    try {
        const stat = await fs.stat(folder.path);
        if (stat.isDirectory()) {
            const entries = await fs.readdir(folder.path);
            online =
                entries.length > 0 ||
                (await db.Mangas.count({ where: { folder_id: folderId } })) === 0;
        }
    } catch {
        online = false;
    }

    await db.ShelfFolders.update(
        { online, last_checked_at: new Date() },
        { where: { id: folderId } }
    );

    if (online !== folder.online) {
        logger[online ? 'info' : 'warn'](
            `Shelf folder ${folder.path} is now ${online ? 'online' : 'offline'}.`
        );
        invalidateShelfCaches();
    }

    return online;
}

export async function checkAllFolders() {
    for (const folder of await getFolders()) {
        await checkFolder(folder.id);
    }
}

/** Checks all folders now and then every 5 minutes. */
export async function startFolderChecks() {
    await checkAllFolders().catch((err) => logger.error('Checking shelf folders failed:', err));

    if (checkTask) return;
    checkTask = cron.schedule('*/5 * * * *', () => {
        checkAllFolders().catch((err) => logger.error('Checking shelf folders failed:', err));
    });
    checkTask.start();
}

/** Called when reading a file from a folder failed, in case the folder went offline. */
export function recheckFolderOnError(folderId: number) {
    checkFolder(folderId).catch((err) =>
        logger.error(`Checking shelf folder ${folderId} failed:`, err)
    );
}

/** Why an absolute path cannot become a shelf folder next to the existing ones, if it can't. */
function findOverlap(resolved: string, folders: ShelfFolder[]): string | null {
    for (const folder of folders) {
        const other = path.resolve(folder.path);
        if (resolved === other) return 'This folder is already part of a shelf.';
        if (resolved.startsWith(withSep(other)) || other.startsWith(withSep(resolved))) {
            return `Folder overlaps with existing folder ${folder.path}.`;
        }
    }
    return null;
}

/** Appends a separator unless the path already ends with one, as a filesystem root does. */
function withSep(p: string) {
    return p.endsWith(path.sep) ? p : p + path.sep;
}

export interface DirectoryListing {
    path: string;
    parent: string | null;
    unavailable: string | null;
    directories: { name: string; path: string; unavailable: string | null }[];
}

export async function listDirectory(dir?: string): Promise<DirectoryListing> {
    const resolved = dir ? path.resolve(dir) : path.parse(process.cwd()).root;
    const folders = await getFolders();

    const entries = await fs.readdir(resolved, { withFileTypes: true });
    const directories = [];
    for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const full = path.join(resolved, entry.name);
        let isDir = entry.isDirectory();
        if (!isDir && entry.isSymbolicLink()) {
            isDir = await fs
                .stat(full)
                .then((s) => s.isDirectory())
                .catch(() => false);
        }
        if (isDir) {
            directories.push({
                name: entry.name,
                path: full,
                unavailable: findOverlap(full, folders),
            });
        }
    }
    directories.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    const parent = path.dirname(resolved);
    return {
        path: resolved,
        parent: parent === resolved ? null : parent,
        unavailable: findOverlap(resolved, folders),
        directories,
    };
}

/**
 * Validates a folder path for a new shelf folder.
 * @returns An error message, or null if the path can be used.
 */
export async function validateFolderPath(folderPath: string): Promise<string | null> {
    if (!path.isAbsolute(folderPath)) return 'Folder path must be absolute.';

    const resolved = path.resolve(folderPath);
    const overlap = findOverlap(resolved, await getFolders());
    if (overlap) return overlap;

    try {
        if (!(await fs.stat(resolved)).isDirectory()) return 'Path is not a directory.';
    } catch {
        return 'Folder does not exist or is not readable.';
    }

    return null;
}

/**
 * Deletes mangas with their chapters, reading progress, reading list entries and tags.
 * Does not touch any files in the library.
 */
export async function deleteMangas(mangaIds: string[]) {
    if (mangaIds.length === 0) return;

    const chapterIds = (
        await db.Chapters.findAll({
            where: { manga_id: { [Op.in]: mangaIds } },
            attributes: ['id'],
            raw: true,
        })
    ).map((c: any) => c.id);

    await db.ChapterProgress.destroy({ where: { chapter_id: { [Op.in]: chapterIds } } });
    await db.ReadingLists.destroy({ where: { manga_id: { [Op.in]: mangaIds } } });
    await db.MangaTags.destroy({ where: { manga_id: { [Op.in]: mangaIds } } });
    await db.Chapters.destroy({ where: { manga_id: { [Op.in]: mangaIds } } });
    await db.Mangas.destroy({ where: { id: { [Op.in]: mangaIds } } });

    for (const id of mangaIds) await deleteMangaFromIndex(id);
}

/** Deletes shelf folders and every manga in them from the database. */
export async function deleteFolders(folderIds: number[]) {
    const mangaIds = (
        await db.Mangas.findAll({
            where: { folder_id: { [Op.in]: folderIds } },
            attributes: ['id'],
            raw: true,
        })
    ).map((m: any) => m.id);

    await deleteMangas(mangaIds);
    await db.ShelfFolders.destroy({ where: { id: { [Op.in]: folderIds } } });
    invalidateShelfCaches();
}

/** Ids of the shelves marked as default for newly registered users. */
export async function getDefaultShelfIds(): Promise<number[]> {
    const rows = await db.Shelves.findAll({
        where: { is_default: true },
        attributes: ['id'],
        raw: true,
    });
    return rows.map((r: any) => r.id);
}

/** Replaces the shelves a user has access to. Unknown shelf ids are ignored. */
export async function setUserShelves(userId: number, shelfIds: number[], transaction?: any) {
    const existing = await db.Shelves.findAll({
        where: { id: { [Op.in]: shelfIds } },
        attributes: ['id'],
        raw: true,
        transaction,
    });

    await db.UserShelves.destroy({ where: { user_id: userId }, transaction });
    await db.UserShelves.bulkCreate(
        existing.map((s: any) => ({ user_id: userId, shelf_id: s.id })),
        { transaction }
    );
    invalidateShelfCaches();
}
