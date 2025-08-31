import express from 'express';
import { db } from '../../../db/initDatabase.js';
import logger from '../../../util/logging/logger.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';

const activityRouter = express.Router();

activityRouter.use(authenticate());
activityRouter.use(requireRole('admin'));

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
                    attributes: ['id', 'username', 'profile_picture'],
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
                    attributes: ['id', 'username', 'profile_picture'],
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
                    attributes: ['id', 'username', 'profile_picture'],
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

export default activityRouter;
