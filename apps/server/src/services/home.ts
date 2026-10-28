import {
    Op,
    QueryTypes,
    col,
    fn,
    literal,
    where as sequelizeWhere,
    type Order,
    type WhereOptions,
} from 'sequelize';
import {
    CUSTOM_ROW_MAX_LIMIT,
    CustomRowSorts,
    type CustomRowConfig,
    type DiscoverPage,
    type HomeRow,
    type HomeRowData,
    type HomeRowGroups,
    type HomeRowSetting,
} from '@inkami/shared/interfaces/HomeAttributes';
import {
    isContentRating,
    isSeriesStatus,
    isSeriesType,
    type SeriesType,
} from '@inkami/shared/interfaces/SeriesAttributes';
import { db } from '../db/initDatabase.js';
import { sequelize } from '../db/sequelize.js';
import { AccessUser, getVisibleFolderIds, visibleSeriesSql, visibleSeriesWhere } from './access.js';
import { withBookCounts } from './bookCounts.js';
import { getFolders } from './shelves.js';
import { fetchServerSettings, setServerSetting } from './settings.js';

const ROW_SIZE = 20;
const DISCOVER_GROUP_SIZE = 15;

const LATEST_BOOK_SQL = `(SELECT MAX(lb.created_at) FROM "Books" AS lb WHERE lb.series_id = "Series".id)`;
const latestBookOrder: Order = [
    [fn('COALESCE', literal(LATEST_BOOK_SQL), col('Series.created_at')), 'DESC'],
    [col('Series.id'), 'ASC'],
];

const BUILT_IN_ROWS: HomeRow[] = [
    { id: 'featured', kind: 'featured', enabled: true },
    { id: 'continue_reading', kind: 'continue_reading', enabled: true },
    { id: 'new_for_you', kind: 'new_for_you', enabled: true },
    { id: 'reading_list', kind: 'reading_list', enabled: true },
    {
        id: 'recently_updated',
        kind: 'recently_updated',
        enabled: true,
        library: { sortBy: 'latest_book', sortOrder: 'desc' },
    },
    { id: 'popular', kind: 'popular', enabled: true },
    {
        id: 'recently_added',
        kind: 'recently_added',
        enabled: true,
        library: { sortBy: 'created_at', sortOrder: 'desc' },
    },
    { id: 'start_new', kind: 'start_new', enabled: true, library: { unread: 'true' } },
    { id: 'top_tags', kind: 'top_tags', enabled: true },
];

const TOP_TAG_COUNT = 3;
const TOP_TAG_MIN_SERIES = 3;
const FEATURED_COUNT = 5;

const DISCOVER_ROW: HomeRow = { id: 'discover', kind: 'discover', enabled: true };

async function visibleShelves(user: AccessUser): Promise<{ id: number; name: string }[]> {
    const folderIds = new Set(await getVisibleFolderIds(user));
    const shelfIds = [
        ...new Set((await getFolders()).filter((f) => folderIds.has(f.id)).map((f) => f.shelf_id)),
    ];
    if (shelfIds.length === 0) return [];
    return (await db.Shelves.findAll({
        attributes: ['id', 'name'],
        where: { id: { [Op.in]: shelfIds } },
        order: [['name', 'ASC']],
        raw: true,
    })) as unknown as { id: number; name: string }[];
}

async function visibleTypes(user: AccessUser): Promise<SeriesType[]> {
    const rows = (await db.Series.findAll({
        attributes: [[fn('DISTINCT', col('type')), 'type']],
        where: { [Op.and]: [await visibleSeriesWhere(user), { type: { [Op.ne]: null } }] },
        raw: true,
    })) as unknown as { type: string }[];
    const present = new Set(rows.map((r) => r.type));
    return (['manga', 'manhwa', 'manhua', 'novel', 'oel', 'other'] as const).filter((t) =>
        present.has(t)
    );
}

async function availableRows(user: AccessUser): Promise<HomeRow[]> {
    const rows = [...BUILT_IN_ROWS];

    const types = await visibleTypes(user);
    if (types.length > 1) {
        for (const type of types) {
            rows.push({
                id: `type:${type}`,
                kind: 'type',
                type,
                enabled: true,
                library: { type },
            });
        }
    }

    const shelves = await visibleShelves(user);
    if (shelves.length > 1) {
        for (const shelf of shelves) {
            rows.push({
                id: `shelf:${shelf.id}`,
                kind: 'shelf',
                name: shelf.name,
                enabled: false,
                library: { shelf: String(shelf.id) },
            });
        }
    }

    return rows;
}

export async function getHomeLayout(user: AccessUser): Promise<HomeRow[]> {
    const available = await availableRows(user);
    const byId = new Map(available.map((row) => [row.id, row]));
    const saved = (await fetchServerSettings()).homeRows ?? [];
    const savedDiscover = saved.find((s) => s.id === DISCOVER_ROW.id);

    const rows: HomeRow[] = [];
    for (const setting of saved) {
        if (setting.custom && isCustomRowId(setting.id)) {
            rows.push({
                id: setting.id,
                kind: 'custom',
                enabled: setting.enabled,
                custom: setting.custom,
                library: customRowLibrary(setting.custom),
            });
            continue;
        }
        const row = byId.get(setting.id);
        if (!row) continue;
        rows.push({ ...row, enabled: setting.enabled });
        byId.delete(setting.id);
    }
    rows.push(...byId.values());
    rows.push({ ...DISCOVER_ROW, enabled: savedDiscover?.enabled ?? DISCOVER_ROW.enabled });
    return rows;
}

const isCustomRowId = (id: string) => /^custom:[A-Za-z0-9_-]{1,40}$/.test(id);

const isOptionalString = (value: unknown, max: number) =>
    value === undefined || (typeof value === 'string' && value.length <= max);

function customRowError(config: any): string | null {
    if (!config || typeof config !== 'object') return 'custom must be an object';
    if (typeof config.title !== 'string' || !config.title.trim() || config.title.length > 60) {
        return 'title must be 1-60 characters';
    }
    if (
        config.tags !== undefined &&
        (!Array.isArray(config.tags) ||
            config.tags.length > 20 ||
            !config.tags.every((t: unknown) => typeof t === 'string' && t.length <= 100))
    ) {
        return 'tags must be a list of up to 20 tag names';
    }
    if (config.type !== undefined && !isSeriesType(config.type)) return 'invalid type';
    if (config.status !== undefined && !isSeriesStatus(config.status)) return 'invalid status';
    if (config.contentRating !== undefined && !isContentRating(config.contentRating)) {
        return 'invalid contentRating';
    }
    if (config.shelfId !== undefined && !Number.isInteger(config.shelfId)) {
        return 'shelfId must be an integer';
    }
    if (!isOptionalString(config.author, 200) || !isOptionalString(config.language, 50)) {
        return 'invalid author or language';
    }
    if (config.unreadOnly !== undefined && typeof config.unreadOnly !== 'boolean') {
        return 'unreadOnly must be a boolean';
    }
    if (!CustomRowSorts.includes(config.sortBy)) return 'invalid sortBy';
    if (!['asc', 'desc'].includes(config.sortOrder)) return 'invalid sortOrder';
    if (
        config.limit !== undefined &&
        (!Number.isInteger(config.limit) || config.limit < 1 || config.limit > CUSTOM_ROW_MAX_LIMIT)
    ) {
        return `limit must be between 1 and ${CUSTOM_ROW_MAX_LIMIT}`;
    }
    return null;
}

export async function homeRowError(user: AccessUser, row: HomeRowSetting): Promise<string | null> {
    if (row.id.startsWith('custom:')) {
        if (!isCustomRowId(row.id)) return `Invalid custom row id: ${row.id}`;
        const error = customRowError(row.custom);
        return error ? `${row.id}: ${error}` : null;
    }
    if (row.custom !== undefined) return `${row.id}: only custom rows have a config`;
    if (row.id === DISCOVER_ROW.id) return null;
    return (await availableRows(user)).some((r) => r.id === row.id)
        ? null
        : `Unknown row: ${row.id}`;
}

export function cleanCustomRow(config: CustomRowConfig): CustomRowConfig {
    const clean: CustomRowConfig = {
        title: config.title.trim(),
        sortBy: config.sortBy,
        sortOrder: config.sortOrder,
    };
    const tags = config.tags?.map((t) => t.trim()).filter(Boolean);
    if (tags?.length) {
        clean.tags = tags.filter(
            (tag, i) => tags.findIndex((t) => t.toLowerCase() === tag.toLowerCase()) === i
        );
    }
    if (config.type) clean.type = config.type;
    if (config.status) clean.status = config.status;
    if (config.contentRating) clean.contentRating = config.contentRating;
    if (config.shelfId !== undefined) clean.shelfId = config.shelfId;
    if (config.author?.trim()) clean.author = config.author.trim();
    if (config.language?.trim()) clean.language = config.language.trim();
    if (config.unreadOnly) clean.unreadOnly = true;
    if (config.limit !== undefined) clean.limit = config.limit;
    return clean;
}

function customRowLibrary(config: CustomRowConfig): Record<string, string> {
    const query: Record<string, string> = {};
    if (config.tags?.length) query.tags = config.tags.join(',');
    if (config.type) query.type = config.type;
    if (config.status) query.status = config.status;
    if (config.contentRating) query.content_rating = config.contentRating;
    if (config.shelfId !== undefined) query.shelf = String(config.shelfId);
    if (config.author) query.author = config.author;
    if (config.language) query.language = config.language;
    if (config.unreadOnly) query.unread = 'true';
    // The library pages through its results, which a random order would mix up.
    if (config.sortBy !== 'random') {
        query.sortBy = config.sortBy;
        query.sortOrder = config.sortOrder;
    }
    return query;
}

export async function saveHomeLayout(rows: HomeRowSetting[]) {
    await setServerSetting('homeRows', rows);
}

/** Visible series by id, in the given order, with book counts. */
async function seriesInOrder(user: AccessUser, ids: string[]) {
    if (ids.length === 0) return [];
    const series = await db.Series.findAll({
        where: { [Op.and]: [{ id: { [Op.in]: ids } }, await visibleSeriesWhere(user)] },
    });
    const byId = new Map(series.map((s) => [s.getDataValue('id') as string, s]));
    return withBookCounts(ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) as any[]);
}

async function seriesRow(user: AccessUser, where: WhereOptions, order: Order, limit = ROW_SIZE) {
    const series = await db.Series.findAll({
        where: { [Op.and]: [await visibleSeriesWhere(user), where] },
        order,
        limit,
    });
    return withBookCounts(series as any[]);
}

async function newForYou(user: AccessUser): Promise<HomeRowData> {
    const rows = (await sequelize.query(
        `WITH last_read AS (
            SELECT b.series_id, MAX(p.updated_at) AS last_read
            FROM ReadProgress p
            JOIN Books b ON b.id = p.book_id
            WHERE p.user_id = :userId
            GROUP BY b.series_id
        )
        SELECT s.id, COUNT(nb.id) AS new_books
        FROM last_read lr
        JOIN Series s ON s.id = lr.series_id
        JOIN Books nb ON nb.series_id = s.id AND julianday(nb.created_at) > julianday(lr.last_read)
        LEFT JOIN ReadProgress np ON np.book_id = nb.id AND np.user_id = :userId
        WHERE np.book_id IS NULL AND ${await visibleSeriesSql(user, 's')}
        GROUP BY s.id
        ORDER BY MAX(nb.created_at) DESC
        LIMIT :limit`,
        { replacements: { userId: user.id, limit: ROW_SIZE }, type: QueryTypes.SELECT }
    )) as { id: string; new_books: number }[];

    const newBooks = new Map(rows.map((r) => [r.id, Number(r.new_books)]));
    const series = await seriesInOrder(
        user,
        rows.map((r) => r.id)
    );
    return {
        items: series.map((s) => ({ ...s, newBookCount: newBooks.get(s.id as string) })) as any,
    };
}

async function readingList(user: AccessUser): Promise<HomeRowData> {
    const rows = (await sequelize.query(
        `SELECT s.id FROM ReadingLists rl
        JOIN Series s ON s.id = rl.series_id
        WHERE rl.user_id = :userId AND ${await visibleSeriesSql(user, 's')}
        ORDER BY rl.addedAt DESC
        LIMIT :limit`,
        { replacements: { userId: user.id, limit: ROW_SIZE }, type: QueryTypes.SELECT }
    )) as { id: string }[];
    return {
        items: (await seriesInOrder(
            user,
            rows.map((r) => r.id)
        )) as any,
    };
}

const unreadSql = (userId: number) =>
    `NOT EXISTS (SELECT 1 FROM ReadProgress urp JOIN Books urb ON urb.id = urp.book_id
        WHERE urp.user_id = ${Number(userId)} AND urb.series_id = "Series".id)`;

const randomOrder: Order = [[fn('RANDOM'), 'ASC']];

async function customRow(user: AccessUser, config: CustomRowConfig): Promise<HomeRowData> {
    const where: any[] = [];
    if (config.tags?.length) {
        const names = config.tags.map((t) => sequelize.escape(t.toLowerCase())).join(', ');
        where.push(
            literal(`EXISTS (SELECT 1 FROM SeriesTags cst JOIN Tags ct ON ct.id = cst.tag_id
                WHERE cst.series_id = "Series".id AND LOWER(ct.name) IN (${names}))`)
        );
    }
    if (config.type) where.push({ type: config.type });
    if (config.status) where.push({ status: config.status });
    if (config.contentRating) where.push({ content_rating: config.contentRating });
    if (config.shelfId !== undefined) {
        const folderIds = (
            await db.ShelfFolders.findAll({ where: { shelf_id: config.shelfId }, raw: true })
        ).map((f: any) => f.id as number);
        where.push({ folder_id: { [Op.in]: folderIds } });
    }
    if (config.author) {
        where.push(
            sequelizeWhere(fn('LOWER', col('Series.author')), {
                [Op.like]: `%${config.author.toLowerCase()}%`,
            })
        );
    }
    if (config.language) {
        where.push(
            sequelizeWhere(fn('LOWER', col('Series.language')), {
                [Op.like]: `%${config.language.toLowerCase()}%`,
            })
        );
    }
    if (config.unreadOnly) where.push(literal(unreadSql(user.id)));

    const direction = config.sortOrder === 'desc' ? 'DESC' : 'ASC';
    const order: Order =
        config.sortBy === 'random'
            ? randomOrder
            : config.sortBy === 'title'
              ? [[fn('COALESCE', col('Series.display_title'), col('Series.title')), direction]]
              : config.sortBy === 'latest_book'
                ? [[fn('COALESCE', literal(LATEST_BOOK_SQL), col('Series.created_at')), direction]]
                : config.sortBy === 'bookCount'
                  ? [
                        [
                            literal(
                                `(SELECT COUNT(1) FROM "Books" AS bc WHERE bc.series_id = "Series".id)`
                            ),
                            direction,
                        ],
                    ]
                  : [[col('Series.created_at'), direction]];

    return {
        items: (await seriesRow(user, { [Op.and]: where }, order, config.limit ?? ROW_SIZE)) as any,
    };
}

async function featured(user: AccessUser): Promise<HomeRowData> {
    return {
        items: (await seriesRow(
            user,
            { description: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
            randomOrder,
            FEATURED_COUNT
        )) as any,
    };
}

async function popular(user: AccessUser): Promise<HomeRowData> {
    const rows = (await sequelize.query(
        `SELECT s.id
        FROM ReadProgress p
        JOIN Books b ON b.id = p.book_id
        JOIN Series s ON s.id = b.series_id
        WHERE p.user_id != :userId
            AND julianday(p.updated_at) > julianday('now') - 90
            AND ${await visibleSeriesSql(user, 's')}
        GROUP BY s.id
        ORDER BY COUNT(DISTINCT p.user_id) DESC, MAX(p.updated_at) DESC
        LIMIT :limit`,
        { replacements: { userId: user.id, limit: ROW_SIZE }, type: QueryTypes.SELECT }
    )) as { id: string }[];
    return {
        items: (await seriesInOrder(
            user,
            rows.map((r) => r.id)
        )) as any,
    };
}

export async function getTopTagRows(user: AccessUser): Promise<HomeRowGroups> {
    const tags = (await sequelize.query(
        `SELECT t.id, t.name, t.slug
        FROM Tags t
        JOIN SeriesTags st ON st.tag_id = t.id
        JOIN Series s ON s.id = st.series_id
        WHERE ${await visibleSeriesSql(user, 's')}
        GROUP BY t.id
        HAVING COUNT(*) >= :min
        ORDER BY COUNT(*) DESC, t.name ASC
        LIMIT :limit`,
        {
            replacements: { min: TOP_TAG_MIN_SERIES, limit: TOP_TAG_COUNT },
            type: QueryTypes.SELECT,
        }
    )) as { id: number; name: string; slug: string }[];

    const groups: HomeRowGroups['groups'] = [];
    for (const tag of tags) {
        const items = await seriesRow(
            user,
            literal(`EXISTS (SELECT 1 FROM SeriesTags tst
                WHERE tst.series_id = "Series".id AND tst.tag_id = ${Number(tag.id)})`),
            randomOrder
        );
        groups.push({
            id: `tag:${tag.slug}`,
            title: tag.name,
            library: { tags: tag.name },
            items: items as any,
        });
    }
    return { groups };
}

export async function getHomeRowData(user: AccessUser, id: string): Promise<HomeRowData | null> {
    if (id === 'featured') return featured(user);
    if (id === 'popular') return popular(user);
    if (id === 'start_new') {
        return { items: (await seriesRow(user, literal(unreadSql(user.id)), randomOrder)) as any };
    }
    if (id.startsWith('custom:')) {
        const saved = (await fetchServerSettings()).homeRows ?? [];
        const config = saved.find((row) => row.id === id)?.custom;
        return config ? customRow(user, config) : null;
    }
    if (id === 'new_for_you') return newForYou(user);
    if (id === 'reading_list') return readingList(user);
    if (id === 'recently_added') {
        return {
            items: (await seriesRow(user, {}, [
                ['created_at', 'DESC'],
                ['id', 'ASC'],
            ])) as any,
        };
    }
    if (id === 'recently_updated') {
        return {
            items: (await seriesRow(
                user,
                literal(
                    `julianday(${LATEST_BOOK_SQL}) > julianday("Series".created_at) + 1.0 / 24`
                ),
                latestBookOrder
            )) as any,
        };
    }

    const [kind, value] = id.split(':');
    if (kind === 'type' && value && isSeriesType(value)) {
        return { items: (await seriesRow(user, { type: value }, latestBookOrder)) as any };
    }
    if (kind === 'shelf' && value) {
        const shelfId = Number(value);
        const folderIds = (
            await db.ShelfFolders.findAll({ where: { shelf_id: shelfId }, raw: true })
        ).map((f: any) => f.id as number);
        if (folderIds.length === 0) return null;
        return {
            items: (await seriesRow(
                user,
                { folder_id: { [Op.in]: folderIds } },
                latestBookOrder
            )) as any,
        };
    }
    return null;
}

export async function getDiscoverPage(
    user: AccessUser,
    offset: number,
    limit: number
): Promise<DiscoverPage> {
    const visible = await visibleSeriesSql(user, 's');
    const sources = (await sequelize.query(
        `SELECT id, title, display_title FROM (
            SELECT s.id, s.title, s.display_title, 0 AS grp, MAX(p.updated_at) AS at
            FROM ReadProgress p
            JOIN Books b ON b.id = p.book_id
            JOIN Series s ON s.id = b.series_id
            WHERE p.user_id = :userId AND ${visible}
            GROUP BY s.id
            UNION ALL
            SELECT s.id, s.title, s.display_title, 1 AS grp, rl.addedAt AS at
            FROM ReadingLists rl
            JOIN Series s ON s.id = rl.series_id
            WHERE rl.user_id = :userId AND ${visible}
            AND NOT EXISTS (
                SELECT 1 FROM ReadProgress p
                JOIN Books b ON b.id = p.book_id
                WHERE p.user_id = :userId AND b.series_id = s.id
            )
        )
        ORDER BY grp, at DESC
        LIMIT :limit OFFSET :offset`,
        {
            replacements: { userId: user.id, limit: limit + 1, offset },
            type: QueryTypes.SELECT,
        }
    )) as { id: string; title: string; display_title: string | null }[];

    const hasMore = sources.length > limit;
    const items: DiscoverPage['items'] = [];

    for (const source of sources.slice(0, limit)) {
        const matches = (await sequelize.query(
            `SELECT s.id
            FROM SeriesTags st
            JOIN SeriesTags src ON src.tag_id = st.tag_id AND src.series_id = :sourceId
            JOIN Series s ON s.id = st.series_id
            WHERE st.series_id != :sourceId AND ${visible}
            AND NOT EXISTS (
                SELECT 1 FROM ReadProgress p
                JOIN Books b ON b.id = p.book_id
                WHERE p.user_id = :userId AND b.series_id = s.id
            )
            GROUP BY s.id
            -- most shared tags first; among equals, prefer series with fewer tags overall
            ORDER BY COUNT(*) DESC,
                (SELECT COUNT(*) FROM SeriesTags t WHERE t.series_id = s.id) ASC,
                s.created_at DESC
            LIMIT :limit`,
            {
                replacements: { sourceId: source.id, userId: user.id, limit: DISCOVER_GROUP_SIZE },
                type: QueryTypes.SELECT,
            }
        )) as { id: string }[];
        if (matches.length === 0) continue;

        items.push({
            source,
            series: (await seriesInOrder(
                user,
                matches.map((m) => m.id)
            )) as any,
        });
    }

    return { items, nextOffset: hasMore ? offset + limit : null };
}
