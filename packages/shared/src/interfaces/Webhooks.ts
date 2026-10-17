import type { ActivityType } from './ActivityAttributes.js';

export type WebhookService = 'discord' | 'slack' | 'custom';

export const WEBHOOK_SERVICES: WebhookService[] = ['discord', 'slack', 'custom'];

export function isWebhookService(value: string): value is WebhookService {
    return WEBHOOK_SERVICES.includes(value as WebhookService);
}

export interface Webhook {
    id: number;
    name: string;
    url: string;
    secret?: string | null;
    service: WebhookService;
    created_at: Date;
    updated_at: Date;
}

export interface WebhookEvent {
    webhook_id: number;
    event_type: ActivityType;
    created_at: Date;
    updated_at: Date;
}

export interface ApiWebhook {
    id: number;
    name: string;
    url: string;
    secret?: string | null;
    service: WebhookService;
    events: ActivityType[];
    created_at: Date;
    updated_at: Date;
}
