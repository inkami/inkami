import express, { Request, Response } from 'express';
import type { HomeRowSetting } from '@inkami/shared/interfaces/HomeAttributes';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import logger from '../../../util/logging/logger.js';
import {
    cleanCustomRow,
    getDiscoverPage,
    getHomeLayout,
    getHomeRowData,
    getTopTagRows,
    homeRowError,
    saveHomeLayout,
} from '../../../services/home.js';

const homeRouter = express.Router();

homeRouter.use(authenticate());

/**
 * @openapi
 * /home/layout:
 *   get:
 *     summary: Get the home rows
 *     description: >
 *       The server's home rows in order, including hidden ones, limited to the shelves and
 *       series types the user can see. Rows the server hasn't configured use their defaults;
 *       per-type and per-shelf rows start hidden. `discover` is always last. `editable` says
 *       whether the user may change the layout (admins only).
 *     tags: [Home]
 *     responses:
 *       200:
 *         description: The home layout
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 *   put:
 *     summary: Save the home rows
 *     description: >
 *       Saves the order and visibility of the home rows for everyone on the server. Admins
 *       only. Unknown row ids are rejected. Custom rows have an id starting with `custom:`
 *       and a `custom` config (title, filters, sort, limit); leaving one out deletes it.
 *     tags: [Home]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               rows:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     enabled:
 *                       type: boolean
 *                     custom:
 *                       type: object
 *     responses:
 *       200:
 *         description: The saved home layout
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
homeRouter.get('/layout', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        res.json({ rows: await getHomeLayout(user), editable: user.role === 'admin' });
    } catch (error) {
        logger.error('Error fetching home layout:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

homeRouter.put('/layout', requireRole('admin'), async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const rows = req.body?.rows;
        if (
            !Array.isArray(rows) ||
            !rows.every((r: any) => r && typeof r.id === 'string' && typeof r.enabled === 'boolean')
        ) {
            return res.status(400).json({ error: 'rows must be a list of { id, enabled }' });
        }
        const ids = new Set<string>();
        for (const row of rows as HomeRowSetting[]) {
            if (ids.has(row.id)) {
                return res.status(400).json({ error: `Duplicate row: ${row.id}` });
            }
            const error = await homeRowError(user, row);
            if (error) return res.status(400).json({ error });
            ids.add(row.id);
        }

        await saveHomeLayout(
            (rows as HomeRowSetting[]).map(({ id, enabled, custom }) =>
                custom ? { id, enabled, custom: cleanCustomRow(custom) } : { id, enabled }
            )
        );
        res.json({ rows: await getHomeLayout(user), editable: true });
    } catch (error) {
        logger.error('Error saving home layout:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /home/rows/{rowId}:
 *   get:
 *     summary: Get the series of a home row
 *     description: >
 *       The series of a series row, e.g. `featured`, `new_for_you`, `start_new`, `popular`,
 *       `type:<type>`, `shelf:<id>` or `custom:<id>`. New for You items carry
 *       `newBookCount`. `top_tags` returns `{ groups }`, one row per popular tag, instead.
 *       Continue reading and discover have their own endpoints.
 *     tags: [Home]
 *     parameters:
 *       - in: path
 *         name: rowId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The row's series
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
homeRouter.get('/rows/:rowId', async (req: Request, res: Response) => {
    try {
        const rowId = String(req.params.rowId);
        if (rowId === 'top_tags') return res.json(await getTopTagRows((req as any).user));
        const data = await getHomeRowData((req as any).user, rowId);
        if (!data) return res.status(404).json({ error: 'Row not found' });
        res.json(data);
    } catch (error) {
        logger.error('Error fetching home row:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * @openapi
 * /home/discover:
 *   get:
 *     summary: Get "Because you read" recommendations
 *     description: >
 *       One group per series the user read (most recent first) with the unread series that
 *       share the most tags with it. Page through with `offset` until `nextOffset` is null.
 *     tags: [Home]
 *     parameters:
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *       - in: query
 *         name: limit
 *         description: How many read series to look at.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 10
 *           default: 3
 *     responses:
 *       200:
 *         description: A page of recommendation groups
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
homeRouter.get('/discover', async (req: Request, res: Response) => {
    try {
        const offset = req.query.offset ? parseInt(String(req.query.offset)) : 0;
        const limit = req.query.limit ? parseInt(String(req.query.limit)) : 3;
        if (isNaN(offset) || offset < 0 || isNaN(limit) || limit < 1 || limit > 10) {
            return res.status(400).json({ error: 'Invalid offset or limit' });
        }
        res.json(await getDiscoverPage((req as any).user, offset, limit));
    } catch (error) {
        logger.error('Error fetching discover page:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default homeRouter;
