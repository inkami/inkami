import express, { Request, Response } from 'express';
import { body, query, validationResult } from 'express-validator';
import { fn, col } from 'sequelize';
import path from 'path';
import { db } from '../../../db/initDatabase.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import logger from '../../../util/logging/logger.js';
import { createActivity } from '../../../services/activities.js';
import {
    checkAllFolders,
    checkFolder,
    deleteFolders,
    invalidateShelfCaches,
    listDirectory,
    validateFolderPath,
} from '../../../services/shelves.js';

const shelvesRouter = express.Router();

shelvesRouter.use(authenticate());
shelvesRouter.use(requireRole('admin'));

function sendValidationErrors(req: Request, res: Response): boolean {
    const errors = validationResult(req);
    if (errors.isEmpty()) return false;
    res.status(400).json({ status: 'error', message: errors.array() });
    return true;
}

/**
 * @openapi
 * /shelves:
 *   get:
 *     summary: Get all shelves
 *     description: Retrieve all shelves with their folders and the number of series in each folder.
 *     tags: [Shelves]
 *     responses:
 *       200:
 *         description: A list of shelves.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Shelf'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.get('/', async (req, res) => {
    try {
        const shelves = await db.Shelves.findAll({
            include: [{ model: db.ShelfFolders, as: 'folders' }],
            order: [
                ['name', 'ASC'],
                [{ model: db.ShelfFolders, as: 'folders' }, 'path', 'ASC'],
            ],
        });

        const counts = await db.Series.findAll({
            attributes: ['folder_id', [fn('COUNT', col('id')), 'count']],
            group: ['folder_id'],
            raw: true,
        });
        const countByFolder = new Map(counts.map((c: any) => [c.folder_id, Number(c.count)]));

        res.json(
            shelves.map((shelf) => {
                const data: any = shelf.toJSON();
                data.folders = data.folders.map((f: any) => ({
                    ...f,
                    seriesCount: countByFolder.get(f.id) ?? 0,
                }));
                return data;
            })
        );
    } catch (error) {
        logger.error('Error fetching shelves:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /shelves:
 *   post:
 *     summary: Create a shelf
 *     tags: [Shelves]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:
 *                 type: string
 *               is_default:
 *                 type: boolean
 *                 description: Whether newly registered users get access to this shelf.
 *     responses:
 *       201:
 *         description: Shelf created
 *       400:
 *         $ref: '#/components/responses/400'
 *       409:
 *         description: A shelf with this name already exists
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.post(
    '/',
    [
        body('name').isString().trim().notEmpty().withMessage('Name is required'),
        body('is_default').optional().isBoolean(),
    ],
    async (req: Request, res: Response) => {
        if (sendValidationErrors(req, res)) return;
        try {
            const { name, is_default } = req.body;
            if (await db.Shelves.findOne({ where: { name } })) {
                return res.status(409).json({ error: 'A shelf with this name already exists.' });
            }

            const shelf = await db.Shelves.create({ name, is_default: !!is_default });

            createActivity({
                level: 'info',
                name: `Shelf "${name}" created`,
                type: 'ShelfCreated',
                userId: (req as any).user.id,
            });

            res.status(201).json(shelf);
        } catch (error) {
            logger.error('Error creating shelf:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /shelves/{shelfId}:
 *   patch:
 *     summary: Update a shelf
 *     tags: [Shelves]
 *     parameters:
 *       - in: path
 *         name: shelfId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               is_default:
 *                 type: boolean
 *     responses:
 *       204:
 *         description: Shelf updated
 *       404:
 *         $ref: '#/components/responses/404'
 *       409:
 *         description: A shelf with this name already exists
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.patch(
    '/:shelfId',
    [
        body('name').optional().isString().trim().notEmpty(),
        body('is_default').optional().isBoolean(),
    ],
    async (req: Request, res: Response) => {
        if (sendValidationErrors(req, res)) return;
        try {
            const shelf = await db.Shelves.findByPk(String(req.params.shelfId));
            if (!shelf) return res.status(404).json({ error: 'Shelf not found' });

            const { name, is_default } = req.body;
            if (name !== undefined && name !== shelf.getDataValue('name')) {
                if (await db.Shelves.findOne({ where: { name } })) {
                    return res
                        .status(409)
                        .json({ error: 'A shelf with this name already exists.' });
                }
            }

            await shelf.update({
                ...(name !== undefined ? { name } : {}),
                ...(is_default !== undefined ? { is_default } : {}),
            });

            res.status(204).send();
        } catch (error) {
            logger.error('Error updating shelf:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /shelves/{shelfId}:
 *   delete:
 *     summary: Delete a shelf
 *     description: Deletes the shelf and all its series, chapters and reading progress from the database. Files are not touched.
 *     tags: [Shelves]
 *     parameters:
 *       - in: path
 *         name: shelfId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       204:
 *         description: Shelf deleted
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.delete('/:shelfId', async (req, res) => {
    try {
        const shelf = await db.Shelves.findByPk(String(req.params.shelfId));
        if (!shelf) return res.status(404).json({ error: 'Shelf not found' });
        const shelfId = shelf.getDataValue('id');

        const folders = await db.ShelfFolders.findAll({
            where: { shelf_id: shelfId },
            attributes: ['id'],
            raw: true,
        });
        await deleteFolders(folders.map((f: any) => f.id));
        await db.UserShelves.destroy({ where: { shelf_id: shelfId } });
        await shelf.destroy();
        invalidateShelfCaches();

        logger.info(
            `${(req as any).user.username} (${(req as any).user.id}) deleted shelf ${shelfId} (${shelf.getDataValue('name')})`
        );
        createActivity({
            level: 'warning',
            name: `Shelf "${shelf.getDataValue('name')}" deleted`,
            type: 'ShelfDeleted',
            userId: (req as any).user.id,
        });

        res.status(204).send();
    } catch (error) {
        logger.error('Error deleting shelf:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /shelves/{shelfId}/folders:
 *   post:
 *     summary: Add a folder to a shelf
 *     description: The folder must be an existing absolute path that does not overlap with any other shelf folder.
 *     tags: [Shelves]
 *     parameters:
 *       - in: path
 *         name: shelfId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [path]
 *             properties:
 *               path:
 *                 type: string
 *                 example: /library/series
 *     responses:
 *       201:
 *         description: Folder added
 *       400:
 *         $ref: '#/components/responses/400'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.post(
    '/:shelfId/folders',
    [body('path').isString().trim().notEmpty().withMessage('Path is required')],
    async (req: Request, res: Response) => {
        if (sendValidationErrors(req, res)) return;
        try {
            const shelf = await db.Shelves.findByPk(String(req.params.shelfId));
            if (!shelf) return res.status(404).json({ error: 'Shelf not found' });

            const error = await validateFolderPath(req.body.path);
            if (error) return res.status(400).json({ error });

            const folder = await db.ShelfFolders.create({
                shelf_id: shelf.getDataValue('id'),
                path: path.resolve(req.body.path),
            });
            invalidateShelfCaches();
            await checkFolder(folder.getDataValue('id'));

            createActivity({
                level: 'info',
                name: `Folder "${folder.getDataValue('path')}" added to shelf "${shelf.getDataValue('name')}"`,
                type: 'ShelfUpdated',
                userId: (req as any).user.id,
            });

            res.status(201).json(await folder.reload());
        } catch (error) {
            logger.error('Error adding shelf folder:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /shelves/{shelfId}/folders/{folderId}:
 *   delete:
 *     summary: Remove a folder from a shelf
 *     description: Removes the folder and deletes all its series, chapters and reading progress from the database. Files are not touched.
 *     tags: [Shelves]
 *     parameters:
 *       - in: path
 *         name: shelfId
 *         required: true
 *         schema: { type: integer }
 *       - in: path
 *         name: folderId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       204:
 *         description: Folder removed
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.delete('/:shelfId/folders/:folderId', async (req, res) => {
    try {
        const folder = await db.ShelfFolders.findOne({
            where: { id: String(req.params.folderId), shelf_id: String(req.params.shelfId) },
        });
        if (!folder) return res.status(404).json({ error: 'Folder not found' });

        await deleteFolders([folder.getDataValue('id')]);

        createActivity({
            level: 'warning',
            name: `Folder "${folder.getDataValue('path')}" removed from shelf`,
            type: 'ShelfUpdated',
            userId: (req as any).user.id,
        });

        res.status(204).send();
    } catch (error) {
        logger.error('Error removing shelf folder:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /shelves/browse:
 *   get:
 *     summary: List directories on the server
 *     description: Lists the subdirectories of a directory, for picking shelf folders. Hidden directories are left out.
 *     tags: [Shelves]
 *     parameters:
 *       - in: query
 *         name: path
 *         required: false
 *         description: Absolute path of the directory to list. Defaults to the filesystem root.
 *         schema: { type: string, example: /library }
 *     responses:
 *       200:
 *         description: The directory and its subdirectories.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 path: { type: string }
 *                 parent: { type: string, nullable: true }
 *                 unavailable:
 *                   type: string
 *                   nullable: true
 *                   description: Why this directory cannot be added as a shelf folder.
 *                 directories:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       name: { type: string }
 *                       path: { type: string }
 *                       unavailable: { type: string, nullable: true }
 *       400:
 *         $ref: '#/components/responses/400'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.get(
    '/browse',
    [query('path').optional().isString()],
    async (req: Request, res: Response) => {
        if (sendValidationErrors(req, res)) return;
        const dir = req.query.path as string | undefined;
        if (dir && !path.isAbsolute(dir)) {
            return res.status(400).json({ error: 'Path must be absolute.' });
        }
        try {
            res.json(await listDirectory(dir));
        } catch (error: any) {
            if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error?.code)) {
                return res.status(404).json({ error: 'Folder does not exist or is not readable.' });
            }
            logger.error('Error browsing directory:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
);

/**
 * @openapi
 * /shelves/check:
 *   post:
 *     summary: Check whether all shelf folders are reachable
 *     description: Folders are also checked automatically every 5 minutes and before each scan.
 *     tags: [Shelves]
 *     responses:
 *       204:
 *         description: Folders checked
 *       500:
 *         $ref: '#/components/responses/500'
 */
shelvesRouter.post('/check', async (req, res) => {
    try {
        await checkAllFolders();
        res.status(204).send();
    } catch (error) {
        logger.error('Error checking shelf folders:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default shelvesRouter;
