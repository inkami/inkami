import { ActivityLevel, ActivityType } from '../../../common/interfaces/ActivityAttributes.js';
import { NODE_ENV } from '../../util/env.js';

export interface WebhookPayload {
    level: ActivityLevel;
    name: string;
    overview?: string | null;
    type: ActivityType;
    userId?: number | null;
}

export abstract class WebhookSender {
    private url: string;
    private secret?: string;

    constructor(url: string, secret?: string) {
        this.url = url;
        this.secret = secret;
    }

    abstract send(payload: WebhookPayload): Promise<void>;

    protected getSenderName(): string {
        return 'Inkami';
    }

    protected getSenderIconUrl(): string {
        return NODE_ENV === 'development'
            ? 'https://f.j4n.net/inkami_discord.png'
            : 'https://inkami.org/logo.png';
    }

    protected getUrl(): string {
        return this.url;
    }

    protected getSecret(): string | undefined {
        return this.secret;
    }

    public static async createWebhookSender(
        service: string,
        url: string,
        secret?: string
    ): Promise<WebhookSender | null> {
        switch (service) {
            case 'discord': {
                const { DiscordWebhookSender } = await import('./DiscordWebhookSender.js');
                return new DiscordWebhookSender(url, secret);
            }
            case 'slack': {
                const { SlackWebhookSender } = await import('./SlackWebhookSender.js');
                return new SlackWebhookSender(url, secret);
            }
            case 'custom': {
                // TODO: Implement Custom Webhook Sender
                return null;
            }
            default:
                return null;
        }
    }
}
