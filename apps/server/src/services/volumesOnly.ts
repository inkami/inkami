import path from 'path';
import { Op } from 'sequelize';
import { db } from '../db/initDatabase.js';
import { parseNumbersFromChapterFileName } from './scans/chapterNumberParser.js';

export async function findVolumesOnlyMangaIds(mangaIds: string[]): Promise<Set<string>> {
    if (mangaIds.length === 0) return new Set();

    const chapters = (await db.Chapters.findAll({
        where: { manga_id: { [Op.in]: mangaIds } },
        attributes: ['manga_id', 'file_path'],
        raw: true,
    })) as unknown as { manga_id: string; file_path: string | null }[];

    const volumesOnly = new Map<string, boolean>();
    for (const { manga_id, file_path } of chapters) {
        const isVolume =
            !!file_path &&
            !!parseNumbersFromChapterFileName(path.basename(file_path)).standaloneVolume;
        volumesOnly.set(manga_id, (volumesOnly.get(manga_id) ?? true) && isVolume);
    }

    return new Set([...volumesOnly].filter(([, only]) => only).map(([id]) => id));
}

/** Adds a `volumesOnly` flag to each manga (Sequelize instances or plain objects). */
export async function withVolumesOnly<T extends { id: string }>(
    mangas: T[]
): Promise<(Record<string, unknown> & { volumesOnly: boolean })[]> {
    const ids = await findVolumesOnlyMangaIds(mangas.map((m) => m.id));
    return mangas.map((m) => {
        const data = typeof (m as any).toJSON === 'function' ? (m as any).toJSON() : m;
        return { ...data, volumesOnly: ids.has(m.id) };
    });
}
