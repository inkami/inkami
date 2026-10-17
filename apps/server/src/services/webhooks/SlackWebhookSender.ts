import { WebhookPayload, WebhookSender } from './WebhookSender.js';

export class SlackWebhookSender extends WebhookSender {
    async send(payload: WebhookPayload): Promise<void> {
        const url = this.getUrl();
        const color =
            payload.level === 'error'
                ? '#D00000'
                : payload.level === 'warning'
                  ? '#FFA500'
                  : '#36a64f';
        const body = {
            icon_url: this.getSenderIconUrl(),
            username: this.getSenderName(),
            attachments: [
                {
                    fallback: payload.name + (payload.overview ? ` - ${payload.overview}` : ''),
                    color: color,
                    fields: [
                        {
                            title: payload.name,
                            value:
                                (payload.overview ? `${payload.overview}\n` : '') +
                                `*Type:* ${payload.type} | *User:* ${payload.userId ? `#${payload.userId}` : 'System'}`,
                            short: false,
                        },
                    ],
                },
            ],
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
