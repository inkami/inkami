import express, { Request, Response } from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { sanitizeUser, UserRoles } from '@inkami/shared/interfaces/UserAttributes';
import { body, validationResult } from 'express-validator';
import { ContentRatings } from '@inkami/shared/interfaces/SeriesAttributes';
import { setUserShelves } from '../../../services/shelves.js';
import logger from '../../../util/logging/logger.js';
import { requireRole } from '../../../middleware/requireRole.js';
import bcrypt from 'bcrypt';
import { generateOpdsPassword } from '../../../util/opdsPassword.js';
import { db } from '../../../db/initDatabase.js';
import { createActivity } from '../../../services/activities.js';
import cache from '../../../util/cache.js';
import path from 'path';
import { CONFIG_PATH } from '../../../util/env.js';
import multer from 'multer';
import fs from 'fs/promises';
import sharp from 'sharp';

const userRouter = express.Router();

const PROFILE_PICTURE_FILENAME = 'profile_picture.webp';

/**
 * @openapi
 * /users/me:
 *   get:
 *     summary: Get current user
 *     description: Retrieve the currently authenticated user.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Me'
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.get('/me', authenticate(), async (req: Request, res: Response) => {
    const user = (req as any).user;

    if (!user) {
        return res.status(401).send('Unauthorized');
    }

    const { id, username, role } = user;
    return res.json({ id, username, role });
});

/**
 * @openapi
 * /users/first-user-exists:
 *   get:
 *     summary: Check if any user exists
 *     description: Check if at least one user exists in the system.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: User exists
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 exists:
 *                   type: boolean
 *                   example: true
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.get('/first-user-exists', async (_req: Request, res: Response) => {
    try {
        const userCount = await db.Users.count();
        return res.json({ exists: userCount > 0 });
    } catch (err) {
        logger.error('Error checking for first user existence:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /users/me/opds-password:
 *   get:
 *     summary: Get current user's OPDS password
 *     description: Retrieve the OPDS password of the currently authenticated user.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 opds_password:
 *                   type: string
 *                   example: 'example-opds-password'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.get('/me/opds-password', authenticate(), async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const userData = await db.Users.findOne({
            where: { id: user.id },
            attributes: ['opds_password'],
        });

        if (!userData) {
            return res.status(404).json({ error: 'User not found' });
        }

        return res.json({ opds_password: userData.getDataValue('opds_password') });
    } catch (err) {
        logger.error('Error fetching OPDS password:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /users/me/opds-password/reset:
 *   post:
 *     summary: Reset current user's OPDS password
 *     description: Generate and set a new OPDS password for the currently authenticated user.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 opds_password:
 *                   type: string
 *                   example: 'new-example-opds-password'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.post('/me/opds-password/reset', authenticate(), async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const newOpdsPassword = generateOpdsPassword();
        const [updatedCount] = await db.Users.update(
            { opds_password: newOpdsPassword },
            { where: { id: user.id } }
        );

        if (updatedCount === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        createActivity({
            level: 'info',
            name: `User "${user.username}" reset their OPDS password`,
            type: 'UserOpdsPasswordReset',
            userId: user.id,
        });

        return res.json({ opds_password: newOpdsPassword });
    } catch (err) {
        logger.error('Error resetting OPDS password:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /users:
 *   get:
 *     summary: Get all users
 *     description: Retrieve a list of all users.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/User'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.get('/', authenticate(), requireRole('admin'), async (req: Request, res: Response) => {
    try {
        const users = await db.Users.findAll();
        const userShelves = await db.UserShelves.findAll({ raw: true });

        const sanitizedUsers = users.map((user) => ({
            ...sanitizeUser(user.toJSON()),
            shelf_ids: userShelves
                .filter((us: any) => us.user_id === user.getDataValue('id'))
                .map((us: any) => us.shelf_id),
        }));

        return res.json(sanitizedUsers);
    } catch (err) {
        logger.error('Error fetching users:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /users/{id}:
 *   get:
 *     summary: Get user by ID
 *     description: Retrieve a user by their ID.
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the user to retrieve.
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Successful response
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.get('/:id', authenticate(), async (req: Request<{ id: string }>, res: Response) => {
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

/**
 * @openapi
 * /users/{id}/profile-picture:
 *   get:
 *     summary: Get user's profile picture
 *     description: Retrieve the profile picture of a user by their ID.
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the user whose profile picture to retrieve.
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Successful response with the profile picture
 *         content:
 *           image/jpeg:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.get('/:id/profile-picture', async (req: Request<{ id: string }>, res: Response) => {
    try {
        const { id } = req.params;

        const ppPath = path.join(CONFIG_PATH, 'users', id, PROFILE_PICTURE_FILENAME);

        if ((await fs.stat(ppPath).catch(() => false)) === false) {
            return res.status(404).json({ error: 'Profile picture not found' });
        }

        res.sendFile(ppPath, {
            root: path.isAbsolute(ppPath) ? undefined : '.',
        });
    } catch (err) {
        logger.error('Error fetching profile picture:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /users:
 *   post:
 *     summary: Create a new user
 *     description: Create a new user with the provided details.
 *     tags: [Users]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - password
 *             properties:
 *               username:
 *                 type: string
 *                 example: 'alice'
 *               password:
 *                 type: string
 *                 example: 'securepassword'
 *               role:
 *                 $ref: '#/components/schemas/UserRole'
 *               max_content_rating:
 *                 $ref: '#/components/schemas/ContentRating'
 *               shelf_ids:
 *                 type: array
 *                 description: IDs of the shelves the user can access.
 *                 items:
 *                   type: integer
 *     responses:
 *       201:
 *         description: User created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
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
        body('role')
            .optional()
            .isIn(UserRoles)
            .withMessage('Role must be one of: ' + UserRoles.join(', '))
            .default('user'),
        body('max_content_rating')
            .optional()
            .isIn(ContentRatings)
            .withMessage('Max content rating must be one of: ' + ContentRatings.join(', ')),
        body('shelf_ids').optional().isArray().withMessage('Shelf IDs must be an array'),
        body('shelf_ids.*').isInt().withMessage('Shelf IDs must be integers'),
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

            const { username, password, role, max_content_rating, shelf_ids } = req.body;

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
                max_content_rating,
            });

            await setUserShelves(newUser.getDataValue('id'), (shelf_ids ?? []).map(Number));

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

const storage = multer.diskStorage({
    destination: (_, __, cb) => cb(null, path.join(CONFIG_PATH, 'temp')),
    filename: (_, file, cb) => {
        const ext = path.extname(file.originalname);
        const base = path.basename(file.originalname, ext).replace(/\s+/g, '-');
        cb(null, `${base}-${Date.now()}${ext}`);
    },
});

const upload = multer({
    storage,
    fileFilter: (_, file, cb) => {
        const ok =
            /^(image\/jpeg|image\/png|image\/webp|image\/gif|image\/bmp|image\/svg\+xml)$/.test(
                file.mimetype
            );
        if (!ok) return cb(null, false);
        cb(null, true);
    },
    limits: {
        fileSize: 5 * 1024 * 1024,
    },
});

/**
 * @openapi
 * /users/{id}/profile-picture:
 *   post:
 *     summary: Upload or update a user's profile picture
 *     description: Upload or update the profile picture for a user by their ID.
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the user whose profile picture to upload or update.
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               profile_picture:
 *                 type: string
 *                 format: binary
 *                 description: The profile picture file to upload.
 *     responses:
 *       201:
 *         description: Profile picture uploaded successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Profile picture uploaded
 *                 url:
 *                   type: string
 *                   example: /api/v1/users/1/profile-picture
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.post(
    '/:id/profile-picture',
    authenticate(),
    upload.single('profile_picture'),
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const user = (req as any).user;
            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const id = parseInt(req.params.id, 10);
            if (isNaN(id)) {
                return res.status(400).json({ error: 'Invalid user ID' });
            }

            if (id !== user.id && user.role !== 'admin') {
                return res.status(403).json({ error: 'Forbidden' });
            }

            const file = req.file;
            if (!file) {
                return res.status(400).json({ error: 'No file uploaded' });
            }

            const outputDir = path.join(CONFIG_PATH, 'users', String(id));
            await fs.mkdir(outputDir, { recursive: true });

            const outputPath = path.join(outputDir, PROFILE_PICTURE_FILENAME);

            await sharp(file.path)
                .resize(512, 512, {
                    fit: 'cover',
                })
                .webp({ quality: 90 })
                .toFile(outputPath);

            await fs.unlink(file.path).catch(() => {});

            return res.status(201).json({
                message: 'Profile picture uploaded',
                url: `/api/v1/users/${id}/profile-picture`,
            });
        } catch (err) {
            logger.error('Error fetching profile picture:', err);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @openapi
 * /users/{id}:
 *   patch:
 *     summary: Update a user
 *     description: Update a user's information
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the user to update
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UserUpdateRequest'
 *     responses:
 *       '200':
 *         description: User updated successfully
 *       '400':
 *         description: Invalid request
 *       '404':
 *         description: User not found
 *       '500':
 *         description: Internal server error
 */
userRouter.patch(
    '/:id',
    authenticate(),
    [
        body('username').optional().isString(),
        body('role').optional().isIn(UserRoles),
        body('max_content_rating').optional({ nullable: true }).isIn(ContentRatings),
        body('shelf_ids').optional().isArray(),
        body('shelf_ids.*').isInt(),
    ],
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const user = (req as any).user;

            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const id = parseInt(req.params.id, 10);
            if (isNaN(id)) {
                return res.status(400).json({ error: 'Invalid user ID' });
            }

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

            const { username, role, max_content_rating, shelf_ids } = req.body;

            if (!username && !role && !max_content_rating && !shelf_ids) {
                return res.status(400).json({ error: 'No fields to update' });
            }

            if ((role || max_content_rating || shelf_ids) && user.role !== 'admin') {
                return res.status(403).json({ error: 'Forbidden, insufficient permissions' });
            }

            const updateData: any = {};

            if (username) updateData.username = username;
            if (role) updateData.role = role;
            if (max_content_rating) updateData.max_content_rating = max_content_rating;

            if (!(await db.Users.findByPk(id))) {
                return res.status(404).json({ error: 'User not found' });
            }

            if (Object.keys(updateData).length > 0) {
                await db.Users.update(updateData, { where: { id } });
            }

            if (shelf_ids) await setUserShelves(id, shelf_ids.map(Number));

            cache.del('series_list_' + id);

            logger.info(
                `${(req as any).user.username} (${(req as any).user.id}) updated user with ID ${id}`
            );

            createActivity({
                level: 'info',
                name: `User #${id} updated`,
                type: 'UserUpdated',
                userId: (req as any).user.id,
            });

            return res.status(204).send();
        } catch (error) {
            logger.error('Error updating user:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @openapi
 * /users/{id}:
 *   delete:
 *     summary: Delete a user
 *     description: Deletes a user by ID
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the user to delete
 *         schema:
 *           type: string
 *     responses:
 *       '204':
 *         description: User deleted successfully
 *       '400':
 *         description: Invalid request
 *       '404':
 *         description: User not found
 *       '500':
 *         description: Internal server error
 */
userRouter.delete(
    '/:id',
    authenticate(),
    requireRole('admin'),
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const user = (req as any).user;

            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const { id } = req.params;

            if (String(id).trim() === String(user.id).trim()) {
                return res.status(400).json({ error: 'You cannot delete yourself' });
            }

            await db.UserShelves.destroy({ where: { user_id: id } });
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
                level: 'warning',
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

/**
 * @openapi
 * /users/{id}/password:
 *   patch:
 *     summary: Change a user's password
 *     description: Users can change their own password (requires current password). Admins can change any user's password without the current password.
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the user whose password will be changed
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - new_password
 *             properties:
 *               old_password:
 *                 type: string
 *                 description: Required when the requester is not an admin
 *               new_password:
 *                 type: string
 *                 description: New password (min 8 characters)
 *                 example: "S3curePa55!"
 *     responses:
 *       204:
 *         description: Password updated successfully
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
userRouter.patch(
    '/:id/password',
    authenticate(),
    [
        body('old_password').optional().isString().withMessage('Old password must be a string'),
        body('new_password')
            .isString()
            .withMessage('New password must be a string')
            .isLength({ min: 3 })
            .withMessage('New password must be at least 3 characters long'),
    ],
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const requester = (req as any).user;
            if (!requester) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const id = parseInt(req.params.id, 10);
            if (isNaN(id)) {
                return res.status(400).json({ error: 'Invalid user ID' });
            }

            const isAdmin = requester.role === 'admin';
            const isSelf = requester.id === id;
            if (!isSelf && !isAdmin) {
                return res.status(403).json({ error: 'Forbidden' });
            }

            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const { old_password, new_password } = req.body as {
                old_password?: string;
                new_password: string;
            };

            const targetUser = await db.Users.findOne({
                where: { id },
                attributes: ['id', 'username', 'password'],
            });

            if (!targetUser) {
                return res.status(404).json({ error: 'User not found' });
            }

            if (!isAdmin) {
                if (!old_password) {
                    return res.status(400).json({ error: 'Old password is required' });
                }

                const matches = await bcrypt.compare(
                    old_password,
                    targetUser.getDataValue('password')
                );
                if (!matches) {
                    return res.status(403).json({ error: 'Old password is incorrect' });
                }
            }

            const isSame = await bcrypt.compare(new_password, targetUser.getDataValue('password'));
            if (isSame) {
                return res
                    .status(400)
                    .json({ error: 'New password must be different from the old password' });
            }

            const hashedPassoword = await bcrypt.hash(new_password, 10);

            const [updatedCount] = await db.Users.update(
                { password: hashedPassoword },
                { where: { id } }
            );

            if (updatedCount === 0) {
                return res.status(404).json({ error: 'User not found' });
            }

            logger.info(
                `${requester.username} (${requester.id}) changed password for user ID ${id}${isAdmin && !isSelf ? ' (admin override)' : ''}`
            );

            createActivity({
                level: 'info',
                name: isSelf
                    ? `User #${id} changed their password`
                    : `Password reset for user #${id} by ${requester.username}`,
                type: 'UserPasswordChanged',
                userId: requester.id,
            });

            return res.status(204).send();
        } catch (error) {
            logger.error('Error changing password:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

export default userRouter;
