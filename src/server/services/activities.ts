import { ActivityLevel, ActivityType } from '../../common/interfaces/ActivityAttributes.js';
import { db } from '../db/initDatabase.js';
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

        const webhooks = await db.Webhooks.findAll();
        for (const webhook of webhooks) {
            const sender = await WebhookSender.createWebhookSender(
                webhook.getDataValue('service'),
                webhook.getDataValue('url'),
                webhook.getDataValue('secret') ?? undefined
            );
            if (sender) {
                await sender.send({
                    userId,
                    level,
                    name,
                    overview: overview ?? null,
                    type,
                });
            }
        }
    } catch (error) {
        console.error('Error creating activity:', error);
    }
}
