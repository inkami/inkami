import express, { Request, Response } from 'express';
import { db } from '../../../db/initDatabase.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { NODE_ENV } from '../../../util/env.js';
import { body, validationResult } from 'express-validator';
import { ActivityLevels, ActivityTypes } from '../../../../common/interfaces/ActivityAttributes.js';
import { createActivity } from '../../../services/activities.js';

const activityRouter = express.Router();

activityRouter.use(authenticate());
activityRouter.use(requireRole('admin'));

/**
 * @openapi
 * /activities:
 *   get:
 *     summary: Get all activities
 *     description: Fetch all activities with pagination.
 *     tags: [Activities]
 *     parameters:
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of activities to retrieve (max 100)
 *         schema:
 *           type: integer
 *           default: 50
 *       - in: query
 *         name: offset
 *         required: false
 *         description: Number of activities to skip
 *         schema:
 *           type: integer
 *           default: 0
 *     responses:
 *       200:
 *         description: Successfully fetched activities
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 activities:
 *                   type: array
 *                   items:
 *                      $ref: '#/components/schemas/Activity'
 *                 total:
 *                   type: integer
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
activityRouter.get('/', async (req, res) => {
    try {
        const limit = parseInt(String(req.query.limit)) || 50;
        if (limit > 100) return res.status(400).json({ error: 'Limit cannot exceed 100' });
        const offset = parseInt(String(req.query.offset)) || 0;

        const activities = await db.Activities.findAll({
            limit,
            offset,
            include: [
                {
                    model: db.Users,
                    as: 'user',
                    attributes: ['id', 'username'],
                    required: false,
                },
            ],
            order: [['created_at', 'DESC']],
        });

        const total = await db.Activities.count();
        return res.json({ activities, total });
    } catch (error) {
        logger.error('Error fetching activities:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /activities/user/{userId}:
 *   get:
 *     summary: Get activities by user ID
 *     description: Fetch activities for a specific user with pagination.
 *     tags: [Activities]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: The ID of the user to retrieve activities for.
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of activities to retrieve (max 100)
 *         schema:
 *           type: integer
 *           default: 50
 *       - in: query
 *         name: offset
 *         required: false
 *         description: Number of activities to skip
 *         schema:
 *           type: integer
 *           default: 0
 *     responses:
 *       200:
 *         description: Successfully fetched activities
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 activities:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Activity'
 *                 total:
 *                   type: integer
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
activityRouter.get('/user/:userId', async (req, res) => {
    try {
        const userId = req.params.userId;
        const limit = parseInt(String(req.query.limit)) || 50;
        if (limit > 100) return res.status(400).json({ error: 'Limit cannot exceed 100' });
        const offset = parseInt(String(req.query.offset)) || 0;

        const activities = await db.Activities.findAll({
            where: { userId },
            limit,
            offset,
            include: [
                {
                    model: db.Users,
                    as: 'user',
                    attributes: ['id', 'username'],
                    required: false,
                },
            ],
            order: [['created_at', 'DESC']],
        });

        const total = await db.Activities.count({ where: { userId } });
        return res.json({ activities, total });
    } catch (error) {
        logger.error('Error fetching activities:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /activities/system:
 *   get:
 *     summary: Get system activities
 *     description: Fetch system activities with pagination.
 *     tags: [Activities]
 *     parameters:
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of activities to retrieve (max 100)
 *         schema:
 *           type: integer
 *           default: 50
 *       - in: query
 *         name: offset
 *         required: false
 *         description: Number of activities to skip
 *         schema:
 *           type: integer
 *           default: 0
 *     responses:
 *       200:
 *         description: Successfully fetched activities
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 activities:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Activity'
 *                 total:
 *                   type: integer
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
activityRouter.get('/system', async (req, res) => {
    try {
        const limit = parseInt(String(req.query.limit)) || 50;
        if (limit > 100) return res.status(400).json({ error: 'Limit cannot exceed 100' });
        const offset = parseInt(String(req.query.offset)) || 0;

        const activities = await db.Activities.findAll({
            where: { userId: null },
            limit,
            offset,
            include: [
                {
                    model: db.Users,
                    as: 'user',
                    attributes: ['id', 'username'],
                    required: false,
                },
            ],
            order: [['created_at', 'DESC']],
        });

        const total = await db.Activities.count({ where: { userId: null } });
        return res.json({ activities, total });
    } catch (error) {
        logger.error('Error fetching activities:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /activities/export:
 *   get:
 *     summary: Export activities as CSV
 *     description: Export all activities in CSV format.
 *     tags: [Activities]
 *     responses:
 *       200:
 *         description: Successfully exported activities
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
activityRouter.get('/export', async (req, res) => {
    try {
        const activities = await db.Activities.findAll({
            include: [
                {
                    model: db.Users,
                    as: 'user',
                    attributes: ['id', 'username'],
                    required: false,
                },
            ],
            order: [['created_at', 'DESC']],
        });

        const csvHeaders = [
            'ID',
            'Level',
            'Type',
            'Name',
            'Overview',
            'User ID',
            'Username',
            'Created At',
        ];
        const csvRows = activities.map((activity) => {
            const act = activity.get({ plain: true });
            return [
                act.id,
                act.level,
                act.type,
                act.name,
                act.overview || '',
                act.user ? act.user.id : '',
                act.user ? act.user.username : '',
                act.created_at.toISOString(),
            ];
        });

        const csvContent = [
            csvHeaders.join(','),
            ...csvRows.map((row) =>
                row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')
            ),
        ].join('\n');

        res.setHeader('Content-Disposition', 'attachment; filename="activities.csv"');
        res.setHeader('Content-Type', 'text/csv');
        res.send(csvContent);
    } catch (error) {
        logger.error('Error exporting activities:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/** * @openapi
 * /activities:
 *   post:
 *     summary: Manually create a new activity
 *     description: Create a new activity log entry. This is only for testing purposes and can be used in development mode only!
 *     tags: [Activities]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               level:
 *                 $ref: '#/components/schemas/ActivityLevel'
 *               type:
 *                 $ref: '#/components/schemas/ActivityType'
 *               name:
 *                 type: string
 *                 example: Manual Activity
 *               overview:
 *                 type: string
 *                 example: This is a manually created activity.
 *               userId:
 *                 type: integer
 *                 example: 1
 *     responses:
 *       201:
 *         description: Activity created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Activity'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
activityRouter.post(
    '/',
    [
        body('level')
            .isString()
            .withMessage('Level must be a string')
            .notEmpty()
            .withMessage('Level is required')
            .isIn(ActivityLevels)
            .withMessage(`Level must be one of: ${ActivityLevels.join(', ')}`),
        body('type')
            .isString()
            .withMessage('Type must be a string')
            .notEmpty()
            .withMessage('Type is required')
            .isIn(ActivityTypes)
            .withMessage(`Type must be one of: ${ActivityTypes.join(', ')}`),
        body('name')
            .isString()
            .withMessage('Name must be a string')
            .notEmpty()
            .withMessage('Name is required'),
        body('overview').isString().withMessage('Overview must be a string').optional(),
        body('userId').isInt().withMessage('User ID must be an integer').optional(),
    ],
    async (req: Request, res: Response) => {
        if (NODE_ENV !== 'development') {
            return res
                .status(403)
                .json({ error: 'Manual activity creation is only allowed in development mode' });
        }

        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const { level, type, name, overview, userId } = req.body;

            const activity = createActivity({
                level,
                type,
                name,
                overview,
                userId,
            });

            return res.status(201).json(activity);
        } catch (error) {
            logger.error('Error creating activity:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

export default activityRouter;
