import express, { Request, Response } from 'express';
import { db } from '../../../db/initDatabase.js';
import { body, validationResult } from 'express-validator';
import {
    ActivityType,
    ActivityTypes,
    isActivityType,
} from '@inkami/shared/interfaces/ActivityAttributes';
import logger from '../../../util/logging/logger.js';
import { createActivity } from '../../../services/activities.js';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { WebhookSender } from '../../../services/webhooks/WebhookSender.js';

const webhookRouter = express.Router();

webhookRouter.use(authenticate());
webhookRouter.use(requireRole('admin'));

/**
 * @openapi
 * /api/v1/webhooks:
 *   get:
 *     summary: Get all webhooks
 *     description: Retrieve a list of all configured webhooks with their associated events
 *     tags:
 *       - Webhooks
 *     responses:
 *       200:
 *         description: Successfully retrieved webhooks
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: integer
 *                     description: Unique webhook identifier
 *                   url:
 *                     type: string
 *                     format: uri
 *                     description: Webhook endpoint URL
 *                     example: https://example.com/webhook
 *                   name:
 *                     type: string
 *                     description: Name of the webhook
 *                     example: My Webhook
 *                   service:
 *                     type: string
 *                     description: Service name associated with the webhook
 *                     example: discord
 *                   WebhookEvents:
 *                     type: array
 *                     items:
 *                       type: object
 *                       properties:
 *                         webhook_id:
 *                           type: integer
 *                         event_type:
 *                           $ref: '#/components/schemas/ActivityType'
 *       401:
 *        $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
webhookRouter.get('/', async (req, res) => {
    try {
        const webhooks = await db.Webhooks.findAll({
            include: [{ model: db.WebhookEvents }],
        });
        return res.status(200).json(webhooks);
    } catch (error) {
        logger.error('Error fetching webhooks:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/webhooks/{id}:
 *   get:
 *     summary: Get a single webhook
 *     description: Retrieve a specific webhook by its ID with associated events
 *     tags:
 *       - Webhooks
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Webhook ID to retrieve
 *         example: 1
 *     responses:
 *       200:
 *         description: Successfully retrieved webhook
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: integer
 *                   description: Unique webhook identifier
 *                 url:
 *                   type: string
 *                   format: uri
 *                   description: Webhook endpoint URL
 *                   example: https://example.com/webhook
 *                 name:
 *                   type: string
 *                   description: Name of the webhook
 *                   example: My Webhook
 *                 service:
 *                   type: string
 *                   description: Service name associated with the webhook
 *                   example: discord
 *                 WebhookEvents:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       webhook_id:
 *                         type: integer
 *                       event_type:
 *                         $ref: '#/components/schemas/ActivityType'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       404:
 *         $ref: '#/components/responses/404'
 *       500:
 *         $ref: '#/components/responses/500'
 */
webhookRouter.get('/:id', async (req: Request<{ id: string }>, res: Response) => {
    try {
        const webhookId = parseInt(req.params.id, 10);

        if (isNaN(webhookId)) {
            return res.status(400).json({ error: 'Invalid webhook ID' });
        }

        const webhook = await db.Webhooks.findByPk(webhookId, {
            include: [{ model: db.WebhookEvents }],
        });

        if (!webhook) {
            return res.status(404).json({ error: 'Webhook not found' });
        }

        return res.status(200).json(webhook);
    } catch (error) {
        logger.error('Error fetching webhook:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /api/v1/webhooks:
 *   post:
 *     summary: Create a new webhook
 *     description: Create a new webhook with specified URL, service, and event types
 *     tags:
 *       - Webhooks
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - url
 *               - service
 *             properties:
 *               url:
 *                 type: string
 *                 format: uri
 *                 description: Webhook endpoint URL
 *                 example: https://example.com/webhook
 *               name:
 *                 type: string
 *                 description: Name of the webhook
 *                 example: My Webhook
 *               service:
 *                 type: string
 *                 description: Service name associated with the webhook
 *                 example: discord
 *               events:
 *                 type: array
 *                 description: Array of event types to subscribe to (optional, defaults to all events)
 *                 items:
 *                   $ref: '#/components/schemas/ActivityType'
 *     responses:
 *       201:
 *         description: Webhook created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: integer
 *                   description: Unique webhook identifier
 *                   example: 1
 *                 url:
 *                   type: string
 *                   format: uri
 *                   example: https://example.com/webhook
 *                 name:
 *                   type: string
 *                   description: Name of the webhook
 *                   example: My Webhook
 *                 service:
 *                   type: string
 *                   example: discord
 *                 WebhookEvents:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       webhook_id:
 *                         type: integer
 *                       event_type:
 *                         $ref: '#/components/schemas/ActivityType'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
webhookRouter.post(
    '/',
    [
        body('url').isURL().withMessage('Invalid URL'),
        body('name').isString().withMessage('Name must be a string'),
        body('service').isString().withMessage('Service must be a string'),
        body('events').isArray().withMessage('Events must be an array of strings').optional({
            nullable: true,
        }),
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

            const { url, service, events, name } = req.body;

            const webhook = await db.Webhooks.create({
                name,
                url,
                service,
            });

            const webhookId = webhook.getDataValue('id');

            const actualEvents: ActivityType[] =
                events && Array.isArray(events)
                    ? events.filter((e: string) => isActivityType(e))
                    : [];
            if (actualEvents.length < 1) actualEvents.push(...ActivityTypes);

            const webhookEvents = actualEvents.map((eventType: ActivityType) => ({
                webhook_id: webhookId,
                event_type: eventType,
            }));
            await db.WebhookEvents.bulkCreate(webhookEvents);

            const createdWebhook = await db.Webhooks.findByPk(webhookId, {
                include: [{ model: db.WebhookEvents }],
            });

            createActivity({
                level: 'info',
                type: 'WebhookCreated',
                name: `Webhook "${name}" added`,
                overview: `Webhook for service "${service}" with ID ${webhookId} created`,
                userId: req.user?.id || null,
            });

            return res.status(201).json(createdWebhook);
        } catch (error) {
            logger.error('Error creating webhook:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @openapi
 * /api/v1/webhooks/{id}:
 *   put:
 *     summary: Update an existing webhook
 *     description: Update webhook configuration including URL, service, and event subscriptions
 *     tags:
 *       - Webhooks
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Webhook ID to update
 *         example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - url
 *               - service
 *             properties:
 *               url:
 *                 type: string
 *                 format: uri
 *                 description: Webhook endpoint URL
 *                 example: https://example.com/webhook
 *               name:
 *                 type: string
 *                 description: Name of the webhook
 *                 example: My Webhook
 *               service:
 *                 type: string
 *                 description: Service name associated with the webhook
 *                 example: discord
 *               events:
 *                 type: array
 *                 description: Array of event types to subscribe to (optional)
 *                 items:
 *                   type: string
 *                   enum: [WebhookCreated, WebhookUpdated, WebhookDeleted]
 *                 example: [WebhookCreated, WebhookUpdated]
 *     responses:
 *       200:
 *         description: Webhook updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: integer
 *                 url:
 *                   type: string
 *                   format: uri
 *                   example: https://example.com/webhook
 *                 name:
 *                   type: string
 *                   description: Name of the webhook
 *                   example: My Webhook
 *                 service:
 *                   type: string
 *                   description: Webhook service name
 *                   example: discord
 *                 WebhookEvents:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       webhook_id:
 *                         type: integer
 *                       event_type:
 *                         type: string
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
webhookRouter.put(
    '/:id',
    [
        body('name').isString().withMessage('Name must be a string'),
        body('url').isURL().withMessage('Invalid URL'),
        body('service').isString().withMessage('Service must be a string'),
        body('events').isArray().withMessage('Events must be an array of strings').optional({
            nullable: true,
        }),
    ],
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    status: 'error',
                    message: errors.array(),
                });
            }

            const webhookId = parseInt(req.params.id, 10);
            const webhook = await db.Webhooks.findByPk(webhookId);
            if (!webhook) return res.status(404).json({ error: 'Webhook not found' });

            const { url, service, events, name } = req.body;

            await webhook.update({
                url: url ?? webhook.getDataValue('url'),
                service: service ?? webhook.getDataValue('service'),
                name: name ?? webhook.getDataValue('name'),
            });

            if (events && Array.isArray(events)) {
                await db.WebhookEvents.destroy({ where: { webhook_id: webhookId } });

                const actualEvents: ActivityType[] = events.filter((e: string) =>
                    isActivityType(e)
                );
                if (actualEvents.length < 1) actualEvents.push(...ActivityTypes);

                const webhookEvents = actualEvents.map((eventType: ActivityType) => ({
                    webhook_id: webhookId,
                    event_type: eventType,
                }));
                await db.WebhookEvents.bulkCreate(webhookEvents);
            }

            const updatedWebhook = await db.Webhooks.findByPk(webhookId, {
                include: [{ model: db.WebhookEvents }],
            });

            createActivity({
                level: 'info',
                type: 'WebhookUpdated',
                name: `Webhook "${name}" updated`,
                overview: `Webhook with ID ${webhookId} updated.`,
                userId: req.user?.id || null,
            });

            return res.status(200).json(updatedWebhook);
        } catch (error) {
            logger.error('Error updating webhook:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @openapi
 * /api/v1/webhooks/{id}/test:
 *   post:
 *     summary: Send a test message to a webhook
 *     tags:
 *       - Webhooks
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       204:
 *         description: The webhook accepted the test message
 *       404:
 *         description: Webhook not found
 *       502:
 *         description: The webhook service rejected the message or could not be reached
 */
webhookRouter.post('/:id/test', async (req: Request<{ id: string }>, res: Response) => {
    const webhook = await db.Webhooks.findByPk(parseInt(req.params.id, 10));
    if (!webhook) return res.status(404).json({ error: 'Webhook not found' });

    const sender = await WebhookSender.createWebhookSender(
        webhook.getDataValue('service'),
        webhook.getDataValue('url')
    );
    if (!sender) return res.status(400).json({ error: 'Unknown webhook service' });

    try {
        await sender.send({
            level: 'info',
            name: 'Test message',
            overview: `Webhook "${webhook.getDataValue('name')}" is set up correctly.`,
            type: 'WebhookUpdated',
            userId: req.user?.id ?? null,
        });
        return res.status(204).send();
    } catch (error: any) {
        logger.warn('Webhook test failed:', error);
        return res.status(502).json({ error: error?.message || 'Webhook could not be reached' });
    }
});

/**
 * @openapi
 * /api/v1/webhooks/{id}:
 *   delete:
 *     summary: Delete a webhook
 *     description: Remove a webhook and all its associated event subscriptions
 *     tags:
 *       - Webhooks
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Webhook ID to delete
 *         example: 1
 *     responses:
 *       200:
 *         description: Webhook deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Webhook deleted successfully
 *       404:
 *         §ref: '#/components/responses/404'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
webhookRouter.delete('/:id', async (req: Request<{ id: string }>, res: Response) => {
    try {
        const webhookId = parseInt(req.params.id, 10);
        const webhook = await db.Webhooks.findByPk(webhookId);
        if (!webhook) {
            return res.status(404).json({ error: 'Webhook not found' });
        }

        await db.Webhooks.destroy({ where: { id: webhookId } });

        createActivity({
            level: 'info',
            type: 'WebhookDeleted',
            name: `Webhook with id ${webhookId} deleted`,
            userId: req.user?.id || null,
        });

        return res.status(200).json({ message: 'Webhook deleted successfully' });
    } catch (error) {
        logger.error('Error deleting webhook:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

export default webhookRouter;
