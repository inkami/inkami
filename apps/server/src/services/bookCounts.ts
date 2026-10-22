import { Op, fn, col } from 'sequelize';
import type { BookCounts } from '@inkami/shared/interfaces/MangaAttributes';
import { db } from '../db/initDatabase.js';

/** Counts the books of each manga by kind. Mangas without books get zeroes. */
export async function getBookCounts(mangaIds: string[]): Promise<Map<string, BookCounts>> {
    const counts = new Map<string, BookCounts>(
        mangaIds.map((id) => [id, { bookCount: 0, volumeCount: 0, chapterCount: 0 }])
    );
    if (mangaIds.length === 0) return counts;

    const rows = (await db.Books.findAll({
        where: { manga_id: { [Op.in]: mangaIds } },
        attributes: ['manga_id', 'kind', [fn('COUNT', col('id')), 'count']],
        group: ['manga_id', 'kind'],
        raw: true,
    })) as unknown as { manga_id: string; kind: string; count: number }[];

    for (const { manga_id, kind, count } of rows) {
        const entry = counts.get(manga_id)!;
        entry.bookCount += Number(count);
        if (kind === 'volume') entry.volumeCount += Number(count);
        if (kind === 'chapter') entry.chapterCount += Number(count);
    }
    return counts;
}

/** Adds book counts to each manga (Sequelize instances or plain objects). */
export async function withBookCounts<T extends { id: string }>(
    mangas: T[]
): Promise<(Record<string, unknown> & BookCounts)[]> {
    const counts = await getBookCounts(mangas.map((m) => m.id));
    return mangas.map((m) => {
        const data = typeof (m as any).toJSON === 'function' ? (m as any).toJSON() : m;
        return { ...data, ...counts.get(m.id)! };
    });
}
