import express from 'express';
import { isSeriesType } from '@inkami/shared/interfaces/SeriesAttributes';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { db } from '../../../../db/initDatabase.js';
import { LibrarySortAttributes } from '@inkami/shared/interfaces/SeriesAttributes';
import { col, fn, Op, Order, where } from 'sequelize';
import { visibleSeriesWhere } from '../../../../services/access.js';
import sequelize from 'sequelize/lib/sequelize';
import logger from '../../../../util/logging/logger.js';
import { withBookCounts } from '../../../../services/bookCounts.js';

const router = express.Router();

const LATEST_BOOK_SQL = `(SELECT MAX(lb.created_at) FROM "Books" AS lb WHERE lb.series_id = "Series".id)`;
const latestBookAt = fn('COALESCE', sequelize.literal(LATEST_BOOK_SQL), col('Series.created_at'));

/**
 * @openapi
 * /series:
 *   get:
 *     summary: Get all series
 *     description: Retrieve a list of all series.
 *     tags: [Series]
 *     parameters:
 *       - in: query
 *         name: minimal
 *         required: false
 *         description: If true, only return series IDs and names.
 *         schema:
 *           type: boolean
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
 *         name: shelf
 *         required: false
 *         description: Only return series in this shelf.
 *         schema:
 *           type: integer
 *       - in: query
 *         name: unread
 *         required: false
 *         description: If true, only return series the user hasn't started.
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: new_books
 *         required: false
 *         description: >
 *           If true, only return series that got new books after they were first added
 *           (books added more than an hour after the series itself).
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: sortBy
 *         required: false
 *         description: >
 *           Field to sort by. `created_at` is when the series was added, `latest_book` when
 *           its newest book was added.
 *         schema:
 *           type: string
 *           enum: [title, last_updated, bookCount, created_at, latest_book]
 *           default: title
 *       - in: query
 *         name: sortOrder
 *         required: false
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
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
 *                 limit:
 *                   type: integer
 *                   description: The maximum number of series returned
 *                   default: 50
 *                 offset:
 *                   type: integer
 *                   description: The offset for pagination
 *                   default: 0
 *       '400':
 *         $ref: '#/components/responses/400'
 *       '401':
 *         $ref: '#/components/responses/401'
 *       '500':
 *         $ref: '#/components/responses/500'
 */
router.get('/', authenticate(), async (req, res) => {
    try {
        const minimal = req.query.minimal; // Only return series ids and names
        if (minimal) {
            const seriesList = await db.Series.findAll({
                attributes: ['id', 'title'],
                order: [['title', 'ASC']],
            });
            return res.json(seriesList);
        }

        const limit = req.query.limit ? parseInt(String(req.query.limit)) : 50;
        if (isNaN(limit) || limit <= 0 || limit > 100) {
            return res.status(400).json({ error: 'Invalid limit parameter' });
        }

        const offset = req.query.offset ? parseInt(String(req.query.offset)) : 0;
        if (isNaN(offset) || offset < 0) {
            return res.status(400).json({ error: 'Invalid offset parameter' });
        }

        const sortBy = req.query.sortBy || LibrarySortAttributes[0];
        if (!LibrarySortAttributes.includes(sortBy as any)) {
            return res.status(400).json({ error: 'Invalid sort parameter' });
        }

        const sortOrder = (req.query.sortOrder || 'ASC').toString().toUpperCase();
        if (!['ASC', 'DESC'].includes(sortOrder as string)) {
            return res.status(400).json({ error: 'Invalid sort order parameter' });
        }

        let order: Order;
        if (sortBy === 'last_updated') {
            order = [
                [fn('COALESCE', col('Series.updated_at'), col('Series.created_at')), sortOrder],
            ];
        } else if (sortBy === 'created_at') {
            order = [[col('Series.created_at'), sortOrder]];
        } else if (sortBy === 'latest_book') {
            order = [[latestBookAt, sortOrder]];
        } else if (sortBy === 'title') {
            order = [[fn('COALESCE', col('Series.display_title'), col('Series.title')), sortOrder]];
        } else {
            order = [[sortBy as string, sortOrder]];
        }
        order.push([col('Series.id'), 'ASC']);

        const whereConditions: any = {
            [Op.and]: [await visibleSeriesWhere((req as any).user)],
        };

        if (req.query.shelf !== undefined) {
            const shelfId = parseInt(String(req.query.shelf));
            if (isNaN(shelfId)) {
                return res.status(400).json({ error: 'Invalid shelf parameter' });
            }
            const folders = await db.ShelfFolders.findAll({
                where: { shelf_id: shelfId },
                attributes: ['id'],
                raw: true,
            });
            whereConditions[Op.and].push({
                folder_id: { [Op.in]: folders.map((f: any) => f.id) },
            });
        }

        if (req.query.unread !== undefined) {
            const unreadParam = String(req.query.unread).toLowerCase();
            if (unreadParam === 'true') {
                whereConditions[Op.and].push(
                    sequelize.literal(
                        `NOT EXISTS (SELECT 1 FROM ReadProgress urp JOIN Books urb ON urb.id = urp.book_id
                        WHERE urp.user_id = ${Number((req as any).user.id)} AND urb.series_id = "Series".id)`
                    )
                );
            } else if (unreadParam !== 'false') {
                return res.status(400).json({ error: 'Invalid unread parameter' });
            }
        }

        if (req.query.new_books !== undefined) {
            const newBooksParam = String(req.query.new_books).toLowerCase();
            if (newBooksParam === 'true') {
                // Books saved in the same scan as the series are part of its initial import.
                whereConditions[Op.and].push(
                    sequelize.literal(
                        `julianday(${LATEST_BOOK_SQL}) > julianday("Series".created_at) + 1.0 / 24`
                    )
                );
            } else if (newBooksParam !== 'false') {
                return res.status(400).json({ error: 'Invalid new_books parameter' });
            }
        }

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
    } catch (error) {
        logger.error('Error fetching series:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
