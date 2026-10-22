import { Op, fn, col } from 'sequelize';
import type { BookCounts } from '@inkami/shared/interfaces/SeriesAttributes';
import { db } from '../db/initDatabase.js';

/** Counts the books of each series by kind. Series without books get zeroes. */
export async function getBookCounts(seriesIds: string[]): Promise<Map<string, BookCounts>> {
    const counts = new Map<string, BookCounts>(
        seriesIds.map((id) => [id, { bookCount: 0, volumeCount: 0, chapterCount: 0 }])
    );
    if (seriesIds.length === 0) return counts;

    const rows = (await db.Books.findAll({
        where: { series_id: { [Op.in]: seriesIds } },
        attributes: ['series_id', 'kind', [fn('COUNT', col('id')), 'count']],
        group: ['series_id', 'kind'],
        raw: true,
    })) as unknown as { series_id: string; kind: string; count: number }[];

    for (const { series_id, kind, count } of rows) {
        const entry = counts.get(series_id)!;
        entry.bookCount += Number(count);
        if (kind === 'volume') entry.volumeCount += Number(count);
        if (kind === 'chapter') entry.chapterCount += Number(count);
    }
    return counts;
}

/** Adds book counts to each series (Sequelize instances or plain objects). */
export async function withBookCounts<T extends { id: string }>(
    seriesList: T[]
): Promise<(Record<string, unknown> & BookCounts)[]> {
    const counts = await getBookCounts(seriesList.map((m) => m.id));
    return seriesList.map((m) => {
        const data = typeof (m as any).toJSON === 'function' ? (m as any).toJSON() : m;
        return { ...data, ...counts.get(m.id)! };
    });
}
