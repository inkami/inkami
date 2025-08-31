import express, { Request, Response } from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { sanitizeUser, UserRoles } from '../../../../common/interfaces/UserAttributes.js';
import { body, validationResult } from 'express-validator';
import { ContentRatings } from '../../../../common/interfaces/MangaAttributes.js';
import logger from '../../../util/logging/logger.js';
import { requireRole } from '../../../middleware/requireRole.js';
import bcrypt from 'bcrypt';
import { generateOpdsPassword } from './auth.js';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../features/activities.js';

const userRouter = express.Router();

userRouter.get('/me', authenticate(), async (req: Request, res: Response) => {
    const user = (req as any).user;

    if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    let { id, username, role, profile_picture } = user;
    if (!profile_picture) profile_picture = null;
    return res.json({ id, username, role, profile_picture });
});

userRouter.get('/', authenticate(), requireRole('admin'), async (req: Request, res: Response) => {
    try {
        const users = await db.Users.findAll();

        const sanitizedUsers = users.map((user) => sanitizeUser(user.toJSON()));

        return res.json(sanitizedUsers);
    } catch (err) {
        logger.error('Error fetching users:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

userRouter.get('/:id', authenticate(), async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const { id } = req.params;
        if (id !== user.id && user.role !== 'admin') {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const userData = await db.Users.findOne({
            where: { id },
        });

        if (!userData) {
            return res.status(404).json({ error: 'User not found' });
        }

        const sanitizedUser = sanitizeUser(userData.toJSON());

        return res.json(sanitizedUser);
    } catch (err) {
        logger.error('Error fetching user:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

userRouter.post(
    '/',
    authenticate(),
    requireRole('admin'),
    [
        body('username')
            .isString()
            .withMessage('Username must be a string')
            .notEmpty()
            .withMessage('Username is required')
            .isLength({ min: 1 })
            .withMessage('Username must be at least 1 character long'),
        body('password')
            .isString()
            .withMessage('Password must be a string')
            .notEmpty()
            .withMessage('Password is required')
            .isLength({ min: 3 })
            .withMessage('Password must be at least 3 characters long'),
        body('profile_picture')
            .optional()
            .isString()
            .withMessage('Profile picture must be a string'),
        body('role')
            .optional()
            .isIn(UserRoles)
            .withMessage('Role must be one of: ' + UserRoles.join(', '))
            .default('user'),
        body('max_content_rating')
            .optional()
            .isIn(ContentRatings)
            .withMessage('Max content rating must be one of: ' + ContentRatings.join(', ')),
    ],
    async (req: Request, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const { username, password, profile_picture, role, max_content_rating } = req.body;

            if (!/^[a-zA-Z0-9_]+$/.test(username)) {
                return res.status(400).json({
                    error: 'Username can only contain alphanumeric characters and underscores.',
                });
            }

            const existingUser = await db.Users.findOne({
                where: { username },
            });

            if (existingUser) {
                return res.status(400).json({ error: 'Username already exists.' });
            }

            const hashedPassword = await bcrypt.hash(password, 10);

            const opdsPassword = generateOpdsPassword();

            const newUser = await db.Users.create({
                username,
                password: hashedPassword,
                opds_password: opdsPassword,
                role: role || 'user',
                profile_picture: profile_picture || null,
                max_content_rating,
            });

            createActivity({
                level: 'info',
                name: `User "${username}" created`,
                type: 'UserCreated',
                userId: (req as any).user.id,
            });

            const sanitizedUser = sanitizeUser(newUser.toJSON());
            return res.status(201).json(sanitizedUser);
        } catch (error) {
            logger.error('Error creating user:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

userRouter.patch(
    '/:id',
    authenticate(),
    [
        body('username').optional().isString(),
        body('profile_picture').optional().isString(),
        body('role').optional().isIn(UserRoles),
        body('max_content_rating').optional().isIn(ContentRatings),
    ],
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;

            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const { id } = req.params;

            if (id !== user.id && user.role !== 'admin') {
                return res.status(403).json({ error: 'Forbidden' });
            }

            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const { username, profile_picture, role, max_content_rating } = req.body;

            if (!username && !profile_picture && !role && !max_content_rating) {
                return res.status(400).json({ error: 'No fields to update' });
            }

            if ((role || max_content_rating) && user.role !== 'admin') {
                return res.status(403).json({ error: 'Forbidden' });
            }

            const updateData: any = {};

            if (username) updateData.username = username;
            if (profile_picture) updateData.profile_picture = profile_picture;
            if (role) updateData.role = role;
            if (max_content_rating) updateData.max_content_rating = max_content_rating;

            const [updatedCount, updatedUsers] = await db.Users.update(updateData, {
                where: { id },
                returning: true,
            });

            if (updatedCount === 0) {
                return res.status(404).json({ error: 'User not found' });
            }

            const updatedUser = updatedUsers[0].toJSON();
            const sanitizedUser = sanitizeUser(updatedUser);

            logger.info(
                `${(req as any).user.username} (${
                    (req as any).user.id
                }) updated user with ID ${id} (${sanitizedUser.username})`
            );

            createActivity({
                level: 'info',
                name: `User "${username}" updated`,
                type: 'UserUpdated',
                userId: (req as any).user.id,
            });

            return res.json(sanitizedUser);
        } catch (error) {
            logger.error('Error updating user:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

userRouter.delete(
    '/:id',
    authenticate(),
    requireRole('admin'),
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;

            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const { id } = req.params;

            if (id === user.id) {
                return res.status(400).json({ error: 'Cannot delete self' });
            }

            const deletedCount = await db.Users.destroy({
                where: { id },
            });

            if (deletedCount === 0) {
                return res.status(404).json({ error: 'User not found' });
            }

            logger.info(
                `${(req as any).user.username} (${(req as any).user.id}) deleted user with ID ${id}`
            );

            createActivity({
                level: 'info',
                name: `User with ID ${id} deleted`,
                type: 'UserDeleted',
                userId: (req as any).user.id,
            });

            return res.status(204).send();
        } catch (error) {
            logger.error('Error deleting user:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

export default userRouter;
