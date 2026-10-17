import { ActivityLevel, ActivityType } from '@inkami/shared/interfaces/ActivityAttributes';
import { db } from '../db/initDatabase.js';
import logger from '../util/logging/logger.js';
import { WebhookSender } from './webhooks/WebhookSender.js';

export async function createActivity({
    level,
    name,
    overview,
    type,
    userId,
}: {
    level: ActivityLevel;
    type: ActivityType;
    name: string;
    overview?: string | null;
    userId?: number | null;
}): Promise<void> {
    try {
        if (userId !== null && userId !== undefined && userId === 0) {
            userId = null;
        }

        await db.Activities.create({
            level,
            name,
            overview,
            type,
            user_id: userId,
        });

        const webhooks = await db.Webhooks.findAll({
            include: [{ model: db.WebhookEvents, where: { event_type: type }, required: true }],
        });
        for (const webhook of webhooks) {
            const sender = await WebhookSender.createWebhookSender(
                webhook.getDataValue('service'),
                webhook.getDataValue('url')
            );
            if (!sender) continue;
            try {
                await sender.send({
                    userId,
                    level,
                    name,
                    overview: overview ?? null,
                    type,
                });
            } catch (error) {
                logger.warn(`Sending webhook "${webhook.getDataValue('name')}" failed:`, error);
            }
        }
    } catch (error) {
        logger.error('Error creating activity:', error);
    }
}
