import { FindOptions, Op, WhereOptions } from 'sequelize';
import { db } from '../db/initDatabase.js';
import { getAllowedRatings } from '../util/allowedRatings.js';
import { ContentRating } from '../../common/interfaces/MangaAttributes.js';
import { getFolders } from './shelves.js';

export interface AccessUser {
    id: number;
    role: string;
    max_content_rating: ContentRating | null;
}

export async function getVisibleFolderIds(user: AccessUser): Promise<number[]> {
    const online = (await getFolders()).filter((f) => f.online);
    if (user.role === 'admin') return online.map((f) => f.id);

    const shelfIds = new Set(
        (
            await db.UserShelves.findAll({
                where: { user_id: user.id },
                attributes: ['shelf_id'],
                raw: true,
            })
        ).map((r: any) => r.shelf_id as number)
    );

    return online.filter((f) => shelfIds.has(f.shelf_id)).map((f) => f.id);
}

export function getUserAllowedRatings(user: AccessUser): string[] {
    return getAllowedRatings(user.max_content_rating, user.role === 'admin');
}

export async function visibleMangaWhere(user: AccessUser): Promise<WhereOptions> {
    return {
        [Op.and]: [
            { folder_id: { [Op.in]: await getVisibleFolderIds(user) } },
            {
                [Op.or]: [
                    { content_rating: { [Op.in]: getUserAllowedRatings(user) } },
                    { content_rating: null },
                ],
            },
        ],
    };
}

export async function visibleMangaMeiliFilter(user: AccessUser): Promise<string> {
    const folderIds = await getVisibleFolderIds(user);
    const ratings = getUserAllowedRatings(user)
        .map((r) => `"${r}"`)
        .join(',');
    return `folder_id IN [${folderIds.join(',') || '-1'}] AND (content_rating IN [${ratings}] OR content_rating IS NULL)`;
}

export async function visibleMangaSql(user: AccessUser, alias: string): Promise<string> {
    const folderIds = await getVisibleFolderIds(user);
    const ratings = getUserAllowedRatings(user)
        .map((r) => `'${r}'`)
        .join(',');
    return `(${alias}.folder_id IN (${folderIds.join(',') || 'NULL'}) AND (${alias}.content_rating IN (${ratings}) OR ${alias}.content_rating IS NULL))`;
}

export async function findVisibleManga(
    user: AccessUser,
    mangaId: string,
    options: Omit<FindOptions, 'where'> = {}
) {
    return db.Mangas.findOne({
        ...options,
        where: { [Op.and]: [{ id: mangaId }, await visibleMangaWhere(user)] },
    });
}

export async function findVisibleChapter(user: AccessUser, chapterId: string) {
    const chapter = await db.Chapters.findByPk(chapterId);
    if (!chapter) return null;

    const manga = await findVisibleManga(user, chapter.getDataValue('manga_id'));
    if (!manga) return null;

    return { chapter, manga };
}
