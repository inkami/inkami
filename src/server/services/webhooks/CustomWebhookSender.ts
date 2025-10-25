import { WebhookPayload, WebhookSender } from './WebhookSender.js';

export class CustomWebhookSender extends WebhookSender {
    async send(payload: WebhookPayload): Promise<void> {
        const url = this.getUrl();
        const color =
            payload.level === 'error'
                ? '#D00000'
                : payload.level === 'warning'
                  ? '#FFA500'
                  : '#36a64f';
        const body = {
            appName: this.getSenderName(),
            appIconUrl: this.getSenderIconUrl(),
            activity: {
                name: payload.name,
                color,
                level: payload.level,
                overview: payload.overview || null,
                type: payload.type || null,
                user: payload.userId || 'System',
            },
        };

        await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });
    }
}
