import { ActivityLevel, ActivityType } from '@inkami/shared/interfaces/ActivityAttributes';
import { NODE_ENV } from '../../util/env.js';
import { fetchServerSettings } from '../settings.js';

export interface WebhookPayload {
    level: ActivityLevel;
    name: string;
    overview?: string | null;
    type: ActivityType;
    userId?: number | null;
}

export abstract class WebhookSender {
    private url: string;

    constructor(url: string) {
        this.url = url;
    }

    abstract send(payload: WebhookPayload): Promise<void>;

    protected async getSenderName(): Promise<string> {
        return (await fetchServerSettings()).serverName;
    }

    protected getSenderIconUrl(): string {
        return NODE_ENV === 'development'
            ? 'https://f.j4n.net/inkami_discord.png'
            : 'https://inkami.org/logo.png';
    }

    protected getUrl(): string {
        return this.url;
    }

    protected async post(body: unknown): Promise<void> {
        const res = await fetch(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
            throw new Error(`Webhook responded with ${res.status} ${res.statusText}`.trim());
        }
    }

    public static async createWebhookSender(
        service: string,
        url: string
    ): Promise<WebhookSender | null> {
        switch (service) {
            case 'discord': {
                const { DiscordWebhookSender } = await import('./DiscordWebhookSender.js');
                return new DiscordWebhookSender(url);
            }
            case 'slack': {
                const { SlackWebhookSender } = await import('./SlackWebhookSender.js');
                return new SlackWebhookSender(url);
            }
            case 'custom': {
                const { CustomWebhookSender } = await import('./CustomWebhookSender.js');
                return new CustomWebhookSender(url);
            }
            default:
                return null;
        }
    }
}
