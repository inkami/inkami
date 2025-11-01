import express from 'express';
import { authenticate } from '../../../../middleware/authenticateToken.js';
import { db } from '../../../../db/initDatabase.js';
import { SortableMangaAttributes } from '../../../../../common/interfaces/MangaAttributes.js';
import { col, fn, Op, Order, where } from 'sequelize';
import { getAllowedRatings } from '../../../../util/allowedRatings.js';
import sequelize from 'sequelize/lib/sequelize';
import logger from '../../../../util/logging/logger.js';

const router = express.Router();

/**
 * @openapi
 * /mangas:
 *   get:
 *     summary: Get all mangas
 *     description: Retrieve a list of all mangas.
 *     tags: [Mangas]
 *     parameters:
 *       - in: query
 *         name: minimal
 *         required: false
 *         description: If true, only return manga IDs and names.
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
 *         description: Filter by manga status.
 *         schema:
 *           type: string
 *           enum: [ongoing, completed, hiatus, cancelled]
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
 *                     $ref: '#/components/schemas/MangaWithChapterCount'
 *                 total:
 *                   type: integer
 *                 limit:
 *                   type: integer
 *                   description: The maximum number of mangas returned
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
        const minimal = req.query.minimal; // Only return manga ids and names
        if (minimal) {
            const mangas = await db.Mangas.findAll({
                attributes: ['id', 'title'],
                order: [['title', 'ASC']],
            });
            return res.json(mangas);
        }

        const limit = req.query.limit ? parseInt(String(req.query.limit)) : 50;
        if (isNaN(limit) || limit <= 0 || limit > 100) {
            return res.status(400).json({ error: 'Invalid limit parameter' });
        }

        const offset = req.query.offset ? parseInt(String(req.query.offset)) : 0;
        if (isNaN(offset) || offset < 0) {
            return res.status(400).json({ error: 'Invalid offset parameter' });
        }

        const sortBy = req.query.sortBy || SortableMangaAttributes[0];
        if (!SortableMangaAttributes.includes(sortBy as any)) {
            return res.status(400).json({ error: 'Invalid sort parameter' });
        }

        const sortOrder = (req.query.sortOrder || 'ASC').toString().toUpperCase();
        if (!['ASC', 'DESC'].includes(sortOrder as string)) {
            return res.status(400).json({ error: 'Invalid sort order parameter' });
        }

        let order: Order;
        if (sortBy === 'last_updated') {
            order = [
                [fn('COALESCE', col('Mangas.updated_at'), col('Mangas.created_at')), sortOrder],
            ];
        } else if (sortBy === 'title') {
            order = [[fn('COALESCE', col('Mangas.display_title'), col('Mangas.title')), sortOrder]];
        } else {
            order = [[sortBy as string, sortOrder]];
        }

        const allowedRatings = getAllowedRatings(
            (req as any).user.max_content_rating,
            (req as any).user.role === 'admin'
        );

        const whereConditions: any = {
            [Op.or]: [{ content_rating: { [Op.in]: allowedRatings } }, { content_rating: null }],
        };

        if (req.query.author) {
            const author = String(req.query.author).trim();
            if (author) {
                whereConditions.author = where(fn('LOWER', col('Mangas.author')), {
                    [Op.like]: `%${author.toLowerCase()}%`,
                });
            }
        }

        if (req.query.artist) {
            const artist = String(req.query.artist).trim();
            if (artist) {
                whereConditions.artist = where(fn('LOWER', col('Mangas.artist')), {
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
                whereConditions.language = where(fn('LOWER', col('Mangas.language')), {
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
                model: db.Chapters,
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

        const total = await db.Mangas.count({
            include: includeConditions,
            where: whereConditions,
            distinct: true,
        });

        const mangas = await db.Mangas.findAll({
            attributes: {
                include: [
                    [
                        sequelize.literal(
                            `(SELECT COUNT(1) FROM "Chapters" AS ch WHERE ch.manga_id = "Mangas".id)`
                        ),
                        'chapterCount',
                    ],
                ],
            },
            include: includeConditions,
            where: whereConditions,
            order,
            group: ['Mangas.id'],
            limit,
            offset,
            subQuery: false,
        });

        res.json({
            items: mangas,
            total,
            limit,
            offset,
        });
    } catch (error) {
        logger.error('Error fetching mangas:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
