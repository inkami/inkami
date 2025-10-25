import { useTranslation } from 'react-i18next';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import {
    ApiWebhook,
    WEBHOOK_SERVICES,
    WebhookService,
} from '../../../../common/interfaces/Webhooks';
import { CircleQuestionMark, Pen, Plus, Trash, Webhook } from 'lucide-react';
import { useState } from 'react';
import Modal from '../../common/Modal';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormErrorBox } from '../../common/FormErrorBox';
import DiscordIcon from '../../icons/DiscordIcon';
import SlackIcon from '../../icons/SlackIcon';

async function createWebhook(
    name: string,
    url: string,
    service: WebhookService,
    secret?: string
): Promise<{ apiKey: string }> {
    const res = await fetch('/api/v1/webhooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, service, secret, name }),
    });

    const ct = res.headers.get('content-type') || '';
    const parse = async () =>
        ct.includes('application/json') ? res.json() : JSON.parse(await res.text());

    if (!res.ok) {
        const data = await parse().catch(() => ({}));
        const msg =
            (data?.error as string) ||
            (Array.isArray(data?.message) ? data.message.map((e: any) => e.msg).join(', ') : '') ||
            `Failed to create webhook (${res.status})`;
        throw new Error(msg);
    }

    return parse();
}

async function updateWebhook(
    id: string,
    name: string,
    url: string,
    service: WebhookService,
    secret?: string | null
): Promise<{ apiKey: string }> {
    const body: any = { url, service, name };

    if (secret === null || secret === '') body.secret = null;
    else if (secret !== undefined) body.secret = secret;

    console.log('Updating webhook with body:', body);

    const res = await fetch(`/api/v1/webhooks/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

    const ct = res.headers.get('content-type') || '';
    const parse = async () =>
        ct.includes('application/json') ? res.json() : JSON.parse(await res.text());

    if (!res.ok) {
        const data = await parse().catch(() => ({}));
        const msg =
            (data?.error as string) ||
            (Array.isArray(data?.message) ? data.message.map((e: any) => e.msg).join(', ') : '') ||
            `Failed to update webhook (${res.status})`;
        throw new Error(msg);
    }

    return parse();
}

async function deleteWebhook(id: string): Promise<void> {
    const res = await fetch(`/api/v1/webhooks/${id}`, {
        method: 'DELETE',
    });

    if (!res.ok) {
        throw new Error(`Failed to delete webhook (${res.status})`);
    }
}

const WebhooksSection = () => {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();

    const [addModalOpen, setAddModalOpen] = useState(false);
    const [newWebhookName, setNewWebhookName] = useState('');
    const [newWebhookUrl, setNewWebhookUrl] = useState('');
    const [newWebhookService, setNewWebhookService] = useState<WebhookService>('discord');
    const [newWebhookSecret, setNewWebhookSecret] = useState<string | undefined>(undefined);

    const [editModalOpen, setEditModalOpen] = useState(false);
    const [editWebhookId, setEditWebhookId] = useState<string | undefined>(undefined);
    const [editWebhookName, setEditWebhookName] = useState('');
    const [editWebhookUrl, setEditWebhookUrl] = useState('');
    const [editWebhookService, setEditWebhookService] = useState<WebhookService>('discord');
    const [editWebhookSecret, setEditWebhookSecret] = useState<string | undefined | null>(
        undefined
    );

    const closeAddModal = () => {
        setNewWebhookName('');
        setNewWebhookUrl('');
        setNewWebhookService('discord');
        setNewWebhookSecret(undefined);
        setAddModalOpen(false);
    };

    const closeEditModal = () => {
        setEditWebhookId(undefined);
        setEditWebhookName('');
        setEditWebhookUrl('');
        setEditWebhookService('discord');
        setEditWebhookSecret(undefined);
        setEditModalOpen(false);
    };

    const startEditingWebhook = (webhook: ApiWebhook) => {
        setEditWebhookId(webhook.id.toString());
        setEditWebhookName(webhook.name);
        setEditWebhookUrl(webhook.url);
        setEditWebhookService(webhook.service);
        setEditWebhookSecret(webhook.secret);
        setEditModalOpen(true);
    };

    const addMutation = useMutation({
        mutationFn: () =>
            createWebhook(newWebhookName, newWebhookUrl, newWebhookService, newWebhookSecret),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
            setNewWebhookName('');
            setNewWebhookUrl('');
            setNewWebhookService('discord');
            setNewWebhookSecret(undefined);
            closeAddModal();
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => deleteWebhook(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
        },
    });

    const editMutation = useMutation({
        mutationFn: () =>
            updateWebhook(
                editWebhookId!,
                editWebhookName,
                editWebhookUrl,
                editWebhookService,
                editWebhookSecret
            ),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
            setEditWebhookId(undefined);
            setEditWebhookName('');
            setEditWebhookUrl('');
            setEditWebhookService('discord');
            setEditWebhookSecret(undefined);
            closeEditModal();
        },
    });

    const {
        data: webhooks,
        isLoading: webhooksLoading,
        isError: webhooksError,
    } = useApiQuery<ApiWebhook[]>(['webhooks'], '/api/v1/webhooks');

    const getWebhookServiceIcon = (service: WebhookService) => {
        switch (service) {
            case 'discord':
                return <DiscordIcon />;
            case 'slack':
                return <SlackIcon />;
            default:
                return <Webhook />;
        }
    };

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_webhooks')}
            </h2>
            {webhooksLoading && <LoadingDisplay />}
            {webhooksError && <ErrorDisplay error={t('dashboard:error_loading_webhooks')} />}
            {webhooks && webhooks.length > 0 ? (
                <div className="grid gap-3">
                    {webhooks.map((webhook) => (
                        <div key={webhook.id} className="card p-4 flex-row items-center gap-4">
                            {getWebhookServiceIcon(webhook.service)}
                            <h3 className="font-semibold text-lg flex-shrink-0">{webhook.name}</h3>
                            <p className="text-xs text-muted-foreground line-clamp-1 flex-1 min-w-0">
                                {webhook.url}
                            </p>
                            <div className="ml-auto flex gap-2 flex-shrink-0">
                                <button
                                    className="btn-ghost"
                                    onClick={() => startEditingWebhook(webhook)}
                                >
                                    <Pen />
                                </button>
                                <button
                                    className="btn-ghost"
                                    onClick={() => deleteMutation.mutate(webhook.id.toString())}
                                    disabled={deleteMutation.isPending}
                                >
                                    <Trash />
                                </button>
                            </div>
                        </div>
                    ))}
                    <button className="btn w-fit" onClick={() => setAddModalOpen(true)}>
                        <Plus />
                        {t('dashboard:add_webhook')}
                    </button>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center">
                    <ErrorDisplay
                        error={t('dashboard:no_webhooks')}
                        icon={<CircleQuestionMark className="h-9 w-9" />}
                        className="mb-3 mt-12"
                    />
                    <button className="btn" onClick={() => setAddModalOpen(true)}>
                        <Plus />
                        {t('dashboard:add_webhook')}
                    </button>
                </div>
            )}

            <Modal isOpen={addModalOpen} onClose={closeAddModal}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        addMutation.mutate();
                    }}
                >
                    <h3 className="text-xl">{t('dashboard:create_webhook')}</h3>
                    {addMutation.isError && (
                        <FormErrorBox error={t('dashboard:failed_to_save_changes')} />
                    )}
                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_name')}</span>
                        <input
                            type="text"
                            className="input"
                            value={newWebhookName}
                            onChange={(e) => setNewWebhookName(e.target.value)}
                            placeholder={t('dashboard:webhook_name_placeholder')}
                            autoFocus
                            required
                        />
                    </label>

                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_url')}</span>
                        <input
                            type="url"
                            className="input"
                            value={newWebhookUrl}
                            onChange={(e) => setNewWebhookUrl(e.target.value)}
                            placeholder="https://example.com/webhook"
                            required
                        />
                    </label>
                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_service')}</span>
                        <select
                            className="select w-full"
                            value={newWebhookService}
                            onChange={(e) => setNewWebhookService(e.target.value as WebhookService)}
                        >
                            {WEBHOOK_SERVICES.map((whService) => (
                                <option key={whService} value={whService}>
                                    {t('dashboard:webhook_service_' + whService)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_secret')}</span>
                        <input
                            type="text"
                            className="input"
                            value={newWebhookSecret || ''}
                            onChange={(e) => setNewWebhookSecret(e.target.value)}
                            placeholder={t('dashboard:webhook_secret_placeholder')}
                        />
                    </label>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" className="btn-secondary" onClick={closeAddModal}>
                            {t('common:cancel')}
                        </button>
                        <button type="submit" className="btn">
                            {t('dashboard:create_webhook')}
                        </button>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={editModalOpen} onClose={closeEditModal}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        editMutation.mutate();
                    }}
                >
                    <h3 className="text-xl">{t('dashboard:edit_webhook')}</h3>
                    {editMutation.isError && (
                        <FormErrorBox error={t('dashboard:failed_to_save_changes')} />
                    )}
                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_name')}</span>
                        <input
                            type="text"
                            className="input"
                            value={editWebhookName}
                            onChange={(e) => setEditWebhookName(e.target.value)}
                            placeholder={t('dashboard:webhook_name_placeholder')}
                            autoFocus
                            required
                        />
                    </label>

                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_url')}</span>
                        <input
                            type="url"
                            className="input"
                            value={editWebhookUrl}
                            onChange={(e) => setEditWebhookUrl(e.target.value)}
                            placeholder="https://example.com/webhook"
                            required
                        />
                    </label>
                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_service')}</span>
                        <select
                            className="select w-full"
                            value={editWebhookService}
                            onChange={(e) =>
                                setEditWebhookService(e.target.value as WebhookService)
                            }
                        >
                            {WEBHOOK_SERVICES.map((whService) => (
                                <option key={whService} value={whService}>
                                    {t('dashboard:webhook_service_' + whService)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="flex flex-col gap-1">
                        <span className="text-sm">{t('dashboard:webhook_secret')}</span>
                        <input
                            type="text"
                            className="input"
                            value={editWebhookSecret || ''}
                            onChange={(e) =>
                                setEditWebhookSecret(
                                    e.target.value.length > 0 ? e.target.value : null
                                )
                            }
                            placeholder={t('dashboard:webhook_secret_placeholder')}
                        />
                    </label>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" className="btn-secondary" onClick={closeEditModal}>
                            {t('common:cancel')}
                        </button>
                        <button type="submit" className="btn">
                            {t('common:save_changes')}
                        </button>
                    </div>
                </form>
            </Modal>
        </section>
    );
};

export default WebhooksSection;
