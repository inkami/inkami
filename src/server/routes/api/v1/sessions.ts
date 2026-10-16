import express from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { db } from '../../../db/initDatabase.js';
import { Op } from 'sequelize';
import { sequelize } from '../../../db/sequelize.js';
import logger from '../../../util/logging/logger.js';

const sessionsRouter = express.Router();

sessionsRouter.use(authenticate());

/**
 * @openapi
 * /api/v1/sessions:
 *   get:
 *     summary: Get active sessions
 *     description: Retrieve a list of active user sessions.
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: A list of active sessions
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/RefreshTokensAttributes'
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
sessionsRouter.get('/', async (req, res) => {
    try {
        const userId = (req as any).user.id;

        const activeRefreshTokens = await db.RefreshTokens.findAll({
            where: {
                user_id: userId,
                revoked_at: null,
                consumed_at: null,
                expires_at: { [Op.gt]: new Date() },
            },
            attributes: {
                exclude: ['token_hash'],
            },
            order: [['issued_at', 'DESC']],
        });

        const currentSessionId = (req as any).sessionId;
        res.json(
            activeRefreshTokens.map((token) => ({
                ...token.toJSON(),
                current: token.getDataValue('id') === currentSessionId,
            }))
        );
    } catch (error) {
        logger.error('Failed to retrieve active sessions:', error);
        res.status(500).json({ message: 'Failed to retrieve active sessions' });
    }
});

/**
 * @openapi
 * /api/v1/sessions/{id}:
 *   delete:
 *     summary: Revoke a user session
 *     description: Revoke a specific user session by ID.
 *     tags: [Auth]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the session to revoke.
 *         schema:
 *           type: integer
 *     responses:
 *       204:
 *         description: Session revoked successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Session revoked
 *                 revoked_count:
 *                   type: integer
 *                   example: 1
 *                 revoked_ids:
 *                   type: array
 *                   items:
 *                     type: integer
 *                     example: 1
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
sessionsRouter.delete('/:id', async (req, res) => {
    const rawId = req.params.id;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid session id' });
    }

    const userId = (req as any).user.id;
    const t = await sequelize.transaction();

    try {
        const root = await db.RefreshTokens.findOne({
            where: { id, user_id: userId },
            transaction: t,
        });

        if (!root) {
            await t.rollback();
            return res.status(404).json({ message: 'Session not found' });
        }

        // Collect the target and all descendants via child_id
        const idsToRevoke: number[] = [];
        let cursor: any = root;

        while (cursor) {
            idsToRevoke.push(cursor.id);
            if (!cursor.child_id) break;
            cursor = await db.RefreshTokens.findOne({
                where: { id: cursor.child_id, user_id: userId },
                transaction: t,
            });

            // If a child exists but belongs to another user (which shouldn't happen), stop.
            if (cursor && cursor.user_id !== userId) break;
        }

        const [affected] = await db.RefreshTokens.update(
            { revoked_at: new Date() },
            {
                where: {
                    id: { [Op.in]: idsToRevoke },
                    revoked_at: null,
                },
                transaction: t,
            }
        );

        await t.commit();

        return res.json({
            message: 'Session revoked',
            revoked_count: affected,
            revoked_ids: affected > 0 ? idsToRevoke : [],
        });
    } catch (err) {
        logger.error('Failed to revoke session:', err);
        await t.rollback();
        return res.status(500).json({ message: 'Failed to revoke session' });
    }
});

export default sessionsRouter;
