import express from 'express';
import { isSeriesType } from '@inkami/shared/interfaces/SeriesAttributes';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { SortableSeriesAttributes } from '@inkami/shared/interfaces/SeriesAttributes';
import { getAllowedRatings } from '../../../../util/allowedRatings.js';
import { visibleSeriesMeiliFilter, visibleSeriesWhere } from '../../../../services/access.js';
import { col, fn, literal, Op, Order, where } from 'sequelize';
import { db } from '../../../../db/initDatabase.js';
import logger from '../../../../util/logging/logger.js';
import { withBookCounts } from '../../../../services/bookCounts.js';
import sequelize from 'sequelize/lib/sequelize';
import { meiliClient } from '../../../../services/meilisearch.js';
import { SERIES_INDEX_NAME } from '../../../../services/meiliIndex.js';

const router = express.Router();

/**
 * @openapi
 * /series/search:
 *   get:
 *     summary: Search series
 *     description: Search for series based on a query string.
 *     tags: [Series]
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         description: The search query string.
 *         schema:
 *           type: string
 *       - in: query
 *         name: author
 *         required: false
 *         description: Filter by author name (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: artist
 *         required: false
 *         description: Filter by artist name (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         required: false
 *         description: Filter by series status.
 *         schema:
 *           type: string
 *           enum: [ongoing, completed, hiatus, cancelled]
 *       - in: query
 *         name: type
 *         required: false
 *         description: Filter by series type.
 *         schema:
 *           type: string
 *           enum: [manga, manhwa, manhua, novel, oel, other]
 *       - in: query
 *         name: content_rating
 *         required: false
 *         description: Filter by content rating.
 *         schema:
 *           type: string
 *           enum: [safe, suggestive, erotica, pornographic]
 *       - in: query
 *         name: language
 *         required: false
 *         description: Filter by language (case-insensitive partial match).
 *         schema:
 *           type: string
 *       - in: query
 *         name: nsfw
 *         required: false
 *         description: Filter by NSFW status.
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: tags
 *         required: false
 *         description: Filter by tag names (comma-separated, case-insensitive).
 *         schema:
 *           type: string
 *       - in: query
 *         name: sortBy
 *         required: false
 *         description: Field to sort by.
 *         schema:
 *           type: string
 *           enum: [title, score, last_updated, bookCount]
 *       - in: query
 *         name: sortOrder
 *         required: false
 *         description: Sort order (ascending or descending).
 *         schema:
 *           type: string
 *           enum: [ASC, DESC]
 *           default: ASC
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Maximum number of results to return.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 50
 *       - in: query
 *         name: offset
 *         required: false
 *         description: Number of results to skip (for pagination).
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *     responses:
 *       '200':
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/SeriesWithBookCounts'
 *                 total:
 *                   type: integer
 *                   description: The total number of series found
 *                 limit:
 *                   type: integer
 *                   description: The maximum number of series returned
 *                 offset:
 *                   type: integer
 *                   description: The offset for pagination
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req, res) => {
    try {
        const q = String(req.query.q || '').trim() || '';

        const limit = req.query.limit ? parseInt(String(req.query.limit)) : 50;
        if (isNaN(limit) || limit <= 0 || limit > 100) {
            return res.status(400).json({ error: 'Invalid limit parameter' });
        }

        const offset = req.query.offset ? parseInt(String(req.query.offset)) : 0;
        if (isNaN(offset) || offset < 0) {
            return res.status(400).json({ error: 'Invalid offset parameter' });
        }

        const sortBy = req.query.sortBy || (q ? 'score' : SortableSeriesAttributes[0]);
        if (!['score', ...SortableSeriesAttributes].includes(sortBy as any)) {
            return res.status(400).json({ error: 'Invalid sort parameter' });
        }

        const sortOrder = (req.query.sortOrder || (q && sortBy === 'score' ? 'DESC' : 'ASC'))
            .toString()
            .toUpperCase();
        if (!['ASC', 'DESC'].includes(sortOrder as string)) {
            return res.status(400).json({ error: 'Invalid sort order parameter' });
        }

        const allowedRatings = getAllowedRatings(
            (req as any).user.max_content_rating,
            (req as any).user.role === 'admin'
        );

        // If meiliclient is defined and available, use Meilisearch for searching
        if (meiliClient) {
            try {
                const index = meiliClient.index(SERIES_INDEX_NAME);

                const filters: string[] = [await visibleSeriesMeiliFilter((req as any).user)];

                if (req.query.content_rating) {
                    const contentRating = String(req.query.content_rating).toLowerCase();
                    if (allowedRatings.includes(contentRating)) {
                        filters.push(`content_rating = "${contentRating}"`);
                    } else {
                        return res
                            .status(400)
                            .json({ error: 'Not allowed to use this content_rating' });
                    }
                }

                if (req.query.status) {
                    filters.push(`status = "${String(req.query.status).toLowerCase()}"`);
                }

                if (req.query.type) {
                    const type = String(req.query.type).toLowerCase();
                    if (!isSeriesType(type)) {
                        return res.status(400).json({ error: 'Invalid type parameter' });
                    }
                    filters.push(`type = "${type}"`);
                }

                if (req.query.language) {
                    filters.push(`language = "${String(req.query.language).toLowerCase()}"`);
                }

                if (req.query.nsfw !== undefined) {
                    const nsfwParam = String(req.query.nsfw).toLowerCase();
                    if (nsfwParam === 'true') filters.push(`nsfw = true`);
                    else if (nsfwParam === 'false') filters.push(`nsfw = false`);
                }

                if (req.query.author) {
                    const author = String(req.query.author).trim().toLowerCase();
                    if (author) filters.push(`author = "${author}"`);
                }

                if (req.query.artist) {
                    const artist = String(req.query.artist).trim().toLowerCase();
                    if (artist) filters.push(`artist = "${artist}"`);
                }

                if (req.query.tags) {
                    const tagNames = String(req.query.tags)
                        .split(',')
                        .map((t) => t.trim())
                        .filter((t) => t.length > 0);

                    if (tagNames.length > 0) {
                        const tagExpr = tagNames
                            .map((t) => `tags = "${t.toLowerCase()}"`)
                            .join(' OR ');
                        filters.push(`(${tagExpr})`);
                    }
                }

                const searchParams: any = {
                    q: q || '',
                    limit,
                    offset,
                    filter: filters.length ? filters.join(' AND ') : undefined,
                };

                if (sortBy && sortBy !== 'score') {
                    const sortFieldMap: Record<string, string> = {
                        book_count: 'bookCount',
                        last_updated: 'updated_at',
                        title: 'display_title',
                    } as any;

                    const field = (sortFieldMap[sortBy as string] as string) || (sortBy as string);
                    searchParams.sort = [`${field}:${sortOrder.toLowerCase()}`];
                }

                const searchResult: any = await index.search(searchParams.q, searchParams);

                const totalHits =
                    (searchResult && (searchResult.estimatedTotalHits ?? searchResult.nbHits)) ||
                    (Array.isArray(searchResult?.hits) ? searchResult.hits.length : 0);

                return res.json({
                    items: await withBookCounts(searchResult.hits || []),
                    total: totalHits,
                    limit,
                    offset,
                });
            } catch (meiliErr) {
                logger.warn('Meilisearch query failed, falling back to DB search:', meiliErr);
            }
        }

        // Build where conditions starting with content rating and search
        const whereConditions: any = {
            [Op.and]: [await visibleSeriesWhere((req as any).user)],
        };

        // Add additional filters
        if (req.query.author) {
            const author = String(req.query.author).trim();
            if (author) {
                whereConditions.author = where(fn('LOWER', col('Series.author')), {
                    [Op.like]: `%${author.toLowerCase()}%`,
                });
            }
        }

        if (req.query.artist) {
            const artist = String(req.query.artist).trim();
            if (artist) {
                whereConditions.artist = where(fn('LOWER', col('Series.artist')), {
                    [Op.like]: `%${artist.toLowerCase()}%`,
                });
            }
        }

        if (req.query.status) {
            const status = String(req.query.status).toLowerCase();
            if (['ongoing', 'completed', 'hiatus', 'cancelled'].includes(status)) {
                whereConditions.status = status;
            } else {
                return res.status(400).json({ error: 'Invalid status parameter' });
            }
        }

        if (req.query.type) {
            const type = String(req.query.type).toLowerCase();
            if (isSeriesType(type)) {
                whereConditions.type = type;
            } else {
                return res.status(400).json({ error: 'Invalid type parameter' });
            }
        }

        if (req.query.content_rating) {
            const contentRating = String(req.query.content_rating).toLowerCase();
            if (['safe', 'suggestive', 'erotica', 'pornographic'].includes(contentRating)) {
                whereConditions.content_rating = contentRating;
            } else {
                return res.status(400).json({ error: 'Invalid content_rating parameter' });
            }
        }

        if (req.query.language) {
            const language = String(req.query.language).trim();
            if (language) {
                whereConditions.language = where(fn('LOWER', col('Series.language')), {
                    [Op.like]: `%${language.toLowerCase()}%`,
                });
            }
        }

        if (req.query.nsfw !== undefined) {
            const nsfwParam = String(req.query.nsfw).toLowerCase();
            if (nsfwParam === 'true') {
                whereConditions.nsfw = true;
            } else if (nsfwParam === 'false') {
                whereConditions.nsfw = false;
            } else {
                return res.status(400).json({ error: 'Invalid nsfw parameter' });
            }
        }

        // Escape % and _ for LIKE
        const like = q.replace(/[%_]/g, (s) => '\\' + s);

        const ilike = (colName: string) =>
            where(fn('LOWER', col(colName)), { [Op.like]: `%${like.toLowerCase()}%` });

        const scoreExpr = q
            ? literal(`
          (CASE WHEN LOWER("Series"."title") LIKE '%${like.toLowerCase()}%' THEN 5 ELSE 0 END) +
          (CASE WHEN LOWER("Series"."display_title") LIKE '%${like.toLowerCase()}%' THEN 5 ELSE 0 END) +
          (CASE WHEN LOWER("Series"."alt_title") LIKE '%${like.toLowerCase()}%' THEN 4 ELSE 0 END) +
          (CASE WHEN LOWER("Tags"."name") LIKE '%${like.toLowerCase()}%' THEN 3 ELSE 0 END) +
          (CASE WHEN LOWER("Series"."description") LIKE '%${like.toLowerCase()}%' THEN 1 ELSE 0 END) +
          (CASE WHEN LOWER("Series"."artist") LIKE '%${like.toLowerCase()}%' THEN 2 ELSE 0 END) +
          (CASE WHEN LOWER("Series"."author") LIKE '%${like.toLowerCase()}%' THEN 2 ELSE 0 END) +
          (CASE WHEN LOWER("Books"."title") LIKE '%${like.toLowerCase()}%' THEN 1 ELSE 0 END)
        `)
            : literal('0');

        // Add search conditions to the where clause
        if (q) {
            whereConditions[Op.and] = whereConditions[Op.and] || [];
            whereConditions[Op.and].push({
                [Op.or]: [
                    ilike('Series.title'),
                    ilike('Series.display_title'),
                    ilike('Series.alt_title'),
                    ilike('Tags.name'),
                    ilike('Series.description'),
                    ilike('Series.artist'),
                    ilike('Series.author'),
                    ilike('Books.title'),
                ],
            });
        }

        // Handle tag filtering
        const includeConditions: any[] = [
            {
                model: db.Books,
                attributes: ['id'],
                required: false,
            },
        ];

        if (req.query.tags) {
            const tagNames = String(req.query.tags)
                .split(',')
                .map((tag) => tag.trim().toLowerCase())
                .filter((tag) => tag.length > 0);

            if (tagNames.length > 0) {
                includeConditions.push({
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: true,
                    through: { attributes: [] },
                    where: {
                        [Op.or]: tagNames.map((tag) =>
                            where(fn('LOWER', col('Tags.name')), { [Op.like]: `%${tag}%` })
                        ),
                    },
                });
            } else {
                includeConditions.push({
                    model: db.Tags,
                    attributes: ['id', 'slug', 'name', 'color'],
                    required: false,
                    through: { attributes: [] },
                });
            }
        } else {
            includeConditions.push({
                model: db.Tags,
                attributes: ['id', 'slug', 'name', 'color'],
                required: false,
                through: { attributes: [] },
            });
        }

        // Determine sort order
        let order: Order;
        if (sortBy === 'score' && q) {
            order = [
                [literal('score'), sortOrder],
                [fn('COALESCE', col('Series.display_title'), col('Series.title')), 'ASC'],
            ];
        } else if (sortBy === 'score' && !q) {
            // If sorting by score but no search query, fall back to title sort ordered ASC
            order = [[fn('COALESCE', col('Series.display_title'), col('Series.title')), 'ASC']];
        } else if (sortBy === 'last_updated') {
            order = [
                [fn('COALESCE', col('Series.updated_at'), col('Series.created_at')), sortOrder],
            ];
        } else if (sortBy === 'title') {
            order = [[fn('COALESCE', col('Series.display_title'), col('Series.title')), sortOrder]];
        } else {
            order = [[sortBy as string, sortOrder]];
        }

        const total = await db.Series.count({
            include: includeConditions,
            where: whereConditions,
            distinct: true,
        });

        const seriesList = await db.Series.findAll({
            attributes: {
                include: [
                    [
                        sequelize.literal(
                            `(SELECT COUNT(1) FROM "Books" AS ch WHERE ch.series_id = "Series".id)`
                        ),
                        'bookCount',
                    ],
                    [scoreExpr, 'score'],
                ],
            },
            include: includeConditions,
            where: whereConditions,
            order,
            group: ['Series.id'],
            limit,
            offset,
            subQuery: false,
        });

        res.json({
            items: await withBookCounts(seriesList as any[]),
            total,
            limit,
            offset,
        });
    } catch (err) {
        logger.error('Error searching series:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
