import express from 'express';
import { db } from '../../../db/initDatabase.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { visibleSeriesWhere } from '../../../services/access.js';
import logger from '../../../util/logging/logger.js';

const tagsRouter = express.Router();

tagsRouter.use(authenticate());

/**
 * @openapi
 * /tags:
 *   get:
 *     summary: Get all tags
 *     description: Retrieve a list of all tags.
 *     tags: [Tags]
 *     responses:
 *       200:
 *         description: A list of tags.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Tag'
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
tagsRouter.get('/', async (req, res) => {
    try {
        const user = (req as any).user;
        // Admins get every tag for editing metadata, users only tags of series they can see.
        const tags = await db.Tags.findAll({
            attributes: ['id', 'name', 'slug', 'color'],
            ...(user.role === 'admin'
                ? {}
                : {
                      include: [
                          {
                              model: db.Series,
                              attributes: [],
                              through: { attributes: [] },
                              where: await visibleSeriesWhere(user),
                              required: true,
                          },
                      ],
                      group: ['Tags.id'],
                  }),
        });

        res.json(tags);
    } catch (error) {
        logger.error('Error fetching tags:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: `Failed to fetch tags.`,
        });
    }
});

export default tagsRouter;
