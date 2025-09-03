import express from 'express';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { db } from '../../../db/initDatabase.js';
import { generateApiKey, hashApiKey } from '../../../features/apiKeyHelpers.js';
import logger from '../../../util/logging/logger.js';

const apiKeysRouter = express.Router();

apiKeysRouter.use(authenticate());

/**
 * @openapi
 * /api/v1/apikeys:
 *   get:
 *     summary: Get all API keys
 *     description: Retrieve a list of all API keys.
 *     tags: [API Keys]
 *     responses:
 *       200:
 *         description: A list of API keys.
 *         content:
 *           application/json:
 *             schema:
 *               type: 'array'
 *               items:
 *                 type: 'object'
 *                 properties:
 *                   id:
 *                     type: 'integer'
 *                     example: 1
 *                   user_id:
 *                     type: 'integer'
 *                     example: 1
 *                   name:
 *                     type: 'string'
 *                     example: 'My API Key'
 *                   created_at:
 *                     type: 'string'
 *                     format: 'date-time'
 *                     example: '2023-01-01T00:00:00Z'
 *                   updated_at:
 *                     type: 'string'
 *                     format: 'date-time'
 *                     example: '2023-01-01T00:00:00Z'
 *                   user:
 *                     type: 'object'
 *                     properties:
 *                       id:
 *                         type: 'integer'
 *                         example: 1
 *                       username:
 *                         type: 'string'
 *                         example: 'alice'
 *                       profile_picture:
 *                         type: 'string'
 *                         nullable: true
 *                         example: 'https://cdn.example.com/avatar.png'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
apiKeysRouter.get('/', requireRole('admin'), async (req, res) => {
    try {
        const allKeys = await db.ApiKeys.findAll({
            attributes: ['id', 'user_id', 'name', 'created_at', 'updated_at'],
            include: [
                {
                    model: db.Users,
                    attributes: ['id', 'username', 'profile_picture'],
                },
            ],
        });

        res.json(allKeys);
    } catch (error) {
        logger.error('Error fetching all API keys:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/apikeys/me:
 *   get:
 *     summary: Get my API keys
 *     description: Retrieve a list of API keys for the authenticated user.
 *     tags: [API Keys]
 *     responses:
 *       200:
 *         description: A list of API keys for the authenticated user.
 *         content:
 *           application/json:
 *             schema:
 *               type: 'array'
 *               items:
 *                 type: 'object'
 *                 properties:
 *                   id:
 *                     type: 'integer'
 *                     example: 1
 *                   user_id:
 *                     type: 'integer'
 *                     example: 1
 *                   name:
 *                     type: 'string'
 *                     example: 'My API Key'
 *                   created_at:
 *                     type: 'string'
 *                     format: 'date-time'
 *                     example: '2023-01-01T00:00:00Z'
 *                   updated_at:
 *                     type: 'string'
 *                     format: 'date-time'
 *                     example: '2023-01-01T00:00:00Z'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
apiKeysRouter.get('/me', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const userKeys = await db.ApiKeys.findAll({
            where: { user_id: userId },
            attributes: ['id', 'user_id', 'name', 'created_at', 'updated_at'],
        });

        res.json(userKeys);
    } catch (error) {
        logger.error('Error fetching user API keys:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/apikeys:
 *   post:
 *     summary: Create a new API key
 *     description: Generate a new API key for the authenticated user.
 *     tags: [API Keys]
 *     parameters:
 *       - in: path
 *         name: name
 *         required: true
 *         description: The name of the API key.
 *         schema:
 *           type: string
 *           example: 'My API Key'
 *     responses:
 *       201:
 *         description: The newly created API key.
 *         content:
 *           application/json:
 *             schema:
 *               type: 'object'
 *               properties:
 *                 apiKey:
 *                   type: 'string'
 *                   example: 'sk_test_4eC39HqLyjWDarjtT1zdp7dc'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
apiKeysRouter.post('/:name', async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const apiKeyName = req.params.name;

        const apiKey = generateApiKey();
        const apiKeyHash = hashApiKey(apiKey);

        await db.ApiKeys.create({ user_id: userId, name: apiKeyName, hashed_key: apiKeyHash });

        res.status(201).json({
            apiKey,
        });
    } catch (error) {
        logger.error('Error creating API key:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/apikeys/{id}:
 *   delete:
 *     summary: Delete an API key
 *     description: Remove an API key for the authenticated user or remove any API key as an admin.
 *     tags: [API Keys]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the API key to delete.
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       204:
 *         description: API key deleted successfully.
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         description: API key not found.
 *       500:
 *         $ref: '#/components/responses/500'
 */
apiKeysRouter.delete('/:id', async (req, res) => {
    try {
        const apiKeyId = parseInt(req.params.id, 10);
        const userId = (req as any).user.id;

        const isAdmin = (req as any).user.role === 'admin';

        const apiKey = isAdmin
            ? await db.ApiKeys.findOne({
                  where: { id: apiKeyId },
              })
            : await db.ApiKeys.findOne({
                  where: { id: apiKeyId, user_id: userId },
              });

        if (!apiKey) {
            return res.status(404).json({ error: 'API key not found' });
        }

        if (isAdmin) {
            await db.ApiKeys.destroy({
                where: { id: apiKeyId },
            });
        } else {
            await db.ApiKeys.destroy({
                where: { id: apiKeyId, user_id: userId },
            });
        }

        res.status(204).send();
    } catch (error) {
        logger.error('Error deleting API key:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default apiKeysRouter;
