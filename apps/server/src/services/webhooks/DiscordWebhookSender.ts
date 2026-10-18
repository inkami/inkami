import { WebhookPayload, WebhookSender } from './WebhookSender.js';

export class DiscordWebhookSender extends WebhookSender {
    async send(payload: WebhookPayload): Promise<void> {
        const color =
            payload.level === 'error'
                ? '#D00000'
                : payload.level === 'warning'
                  ? '#FFA500'
                  : '#36a64f';
        const body = {
            content: '',
            tts: false,
            embeds: [
                {
                    title: payload.name,
                    color: parseInt(color.replace('#', ''), 16),
                    fields: [
                        {
                            name: 'Description',
                            value: payload.overview || '-# *No description provided*',
                            inline: false,
                        },
                        {
                            name: 'Type',
                            value: payload.type || 'Unknown',
                            inline: false,
                        },
                        {
                            name: 'User',
                            value: payload.userId ? `#${payload.userId}` : 'System',
                            inline: false,
                        },
                    ],
                },
            ],
            components: [],
            actions: {},
            flags: 0,
            username: await this.getSenderName(),
            avatar_url: this.getSenderIconUrl(),
        };

        await this.post(body);
    }
}
