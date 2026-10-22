import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert, Pencil, Plus, Send, Trash2, Webhook as WebhookIcon } from 'lucide-react';
import { ActivityTypes, type ActivityType } from '@inkami/shared/interfaces/ActivityAttributes';
import {
    WEBHOOK_SERVICES,
    type Webhook,
    type WebhookService,
} from '@inkami/shared/interfaces/Webhooks';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogClose,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { toastManager } from '@/components/ui/toast';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { ConfirmActionDialog } from '@/components/pages/settings/ConfirmActionDialog';
import { SettingsCard, SettingsHeader } from '@/components/pages/settings/SettingsCard';

const KEY = ['webhooks'];

interface WebhookResponse extends Webhook {
    WebhookEvents: { event_type: ActivityType }[];
}

const EVENT_GROUPS: { label: string; events: ActivityType[] }[] = [
    {
        label: 'webhook_group_server',
        events: ['ServerStart', 'ServerRestart', 'ServerStop', 'ServerShutdown', 'SettingsUpdated'],
    },
    {
        label: 'webhook_group_scans',
        events: [
            'FullScanStarted',
            'FullScanCompleted',
            'SeriesScanStarted',
            'SeriesScanCompleted',
        ],
    },
    {
        label: 'webhook_group_library',
        events: [
            'MetaDataUpdated',
            'MetaDataDeleted',
            'DeletedBook',
            'DeletedFirstPage',
            'ShelfCreated',
            'ShelfUpdated',
            'ShelfDeleted',
            'MangabakaSQLiteDownloadStarted',
            'MangabakaSQLiteDownloadCompleted',
            'MangabakaSQLiteDownloadFailed',
        ],
    },
    {
        label: 'webhook_group_users',
        events: [
            'AuthenticationFail',
            'UserCreated',
            'UserUpdated',
            'UserDeleted',
            'UserPasswordChanged',
            'UserOpdsPasswordReset',
            'ApiKeyCreated',
        ],
    },
    {
        label: 'webhook_group_webhooks',
        events: ['WebhookCreated', 'WebhookUpdated', 'WebhookDeleted'],
    },
];

const ungrouped = ActivityTypes.filter(
    (type) => !EVENT_GROUPS.some((g) => g.events.includes(type))
);
if (ungrouped.length) EVENT_GROUPS.push({ label: 'webhook_group_other', events: ungrouped });

interface WebhookForm {
    name: string;
    url: string;
    service: WebhookService;
    events: ActivityType[];
}

function displayUrl(url: string) {
    try {
        return new URL(url).host;
    } catch {
        return url;
    }
}

function EventPicker({
    value,
    onChange,
}: {
    value: ActivityType[];
    onChange: (value: ActivityType[]) => void;
}) {
    const { t } = useTranslation(['dashboard']);
    const toggle = (events: ActivityType[], on: boolean) =>
        onChange(
            on
                ? [...new Set([...value, ...events])]
                : value.filter((event) => !events.includes(event))
        );

    return (
        <fieldset className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
                <legend className="font-medium text-sm">{t('dashboard:webhook_events')}</legend>
                <div className="flex gap-1">
                    <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => onChange([...ActivityTypes])}
                    >
                        {t('dashboard:select_all')}
                    </Button>
                    <Button type="button" variant="ghost" size="xs" onClick={() => onChange([])}>
                        {t('dashboard:select_none')}
                    </Button>
                </div>
            </div>
            {EVENT_GROUPS.map((group) => {
                const selected = group.events.filter((event) => value.includes(event)).length;
                return (
                    <div
                        key={group.label}
                        className="flex flex-col gap-2 rounded-2xl bg-muted/50 p-3"
                    >
                        <label className="flex items-center gap-2.5 font-medium text-sm">
                            <Checkbox
                                checked={selected === group.events.length}
                                indeterminate={selected > 0 && selected < group.events.length}
                                onCheckedChange={(checked) => toggle(group.events, checked)}
                            />
                            {t(`dashboard:${group.label}`)}
                        </label>
                        <div className="grid gap-x-4 gap-y-2 ps-7 sm:grid-cols-2">
                            {group.events.map((event) => (
                                <label key={event} className="flex items-center gap-2.5 text-sm">
                                    <Checkbox
                                        checked={value.includes(event)}
                                        onCheckedChange={(checked) => toggle([event], checked)}
                                    />
                                    {t(`dashboard:event_${event}`, { defaultValue: event })}
                                </label>
                            ))}
                        </div>
                    </div>
                );
            })}
        </fieldset>
    );
}

function WebhookDialog({
    open,
    onOpenChange,
    webhook,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    webhook: WebhookResponse | null;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [form, setForm] = useState<WebhookForm>(() => ({
        name: webhook?.name ?? '',
        url: webhook?.url ?? '',
        service: webhook?.service ?? 'discord',
        events: webhook?.WebhookEvents.map((e) => e.event_type) ?? [...ActivityTypes],
    }));
    const [validationError, setValidationError] = useState<string | null>(null);
    const set = <K extends keyof WebhookForm>(key: K, value: WebhookForm[K]) =>
        setForm((f) => ({ ...f, [key]: value }));

    const save = useMutation({
        mutationFn: () => {
            const body = { ...form, name: form.name.trim(), url: form.url.trim() };
            return webhook
                ? api.put(`/api/v1/webhooks/${webhook.id}`, body)
                : api.post('/api/v1/webhooks', body);
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: KEY });
            onOpenChange(false);
        },
    });

    const error = validationError ?? save.error?.message;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogPopup className="sm:max-w-xl">
                <Form
                    className="contents"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (form.events.length === 0) {
                            return setValidationError(t('dashboard:webhook_no_events'));
                        }
                        setValidationError(null);
                        save.mutate();
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {webhook ? t('dashboard:edit_webhook') : t('dashboard:add_webhook')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('dashboard:webhook_dialog_description')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogPanel className="flex flex-col gap-4">
                        {error && (
                            <Alert variant="error">
                                <CircleAlert />
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}
                        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                            <Field>
                                <FieldLabel>{t('dashboard:webhook_name')}</FieldLabel>
                                <Input
                                    value={form.name}
                                    onChange={(e) => set('name', e.target.value)}
                                    placeholder={t('dashboard:webhook_name_placeholder')}
                                    autoFocus={!webhook}
                                    required
                                />
                            </Field>
                            <Field>
                                <FieldLabel>{t('dashboard:webhook_service')}</FieldLabel>
                                <Select
                                    items={WEBHOOK_SERVICES.map((service) => ({
                                        value: service,
                                        label: t(`dashboard:webhook_service_${service}`),
                                    }))}
                                    value={form.service}
                                    onValueChange={(v) => v && set('service', v as WebhookService)}
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectPopup>
                                        {WEBHOOK_SERVICES.map((service) => (
                                            <SelectItem key={service} value={service}>
                                                {t(`dashboard:webhook_service_${service}`)}
                                            </SelectItem>
                                        ))}
                                    </SelectPopup>
                                </Select>
                            </Field>
                        </div>
                        <Field>
                            <FieldLabel>{t('dashboard:webhook_url')}</FieldLabel>
                            <Input
                                type="url"
                                className="font-mono"
                                value={form.url}
                                onChange={(e) => set('url', e.target.value)}
                                placeholder="https://discord.com/api/webhooks/…"
                                spellCheck={false}
                                required
                            />
                        </Field>
                        <EventPicker
                            value={form.events}
                            onChange={(events) => set('events', events)}
                        />
                    </DialogPanel>
                    <DialogFooter>
                        <DialogClose render={<Button variant="ghost" />}>
                            {t('common:cancel')}
                        </DialogClose>
                        <Button type="submit" loading={save.isPending}>
                            {webhook ? t('common:save_changes') : t('dashboard:add_webhook')}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogPopup>
        </Dialog>
    );
}

function WebhookRow({
    webhook,
    onEdit,
    onDelete,
}: {
    webhook: WebhookResponse;
    onEdit: () => void;
    onDelete: () => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const eventCount = webhook.WebhookEvents.length;

    const test = useMutation({
        mutationFn: () => api.post(`/api/v1/webhooks/${webhook.id}/test`),
        onSuccess: () =>
            toastManager.add({
                type: 'success',
                title: t('dashboard:webhook_test_sent', { name: webhook.name }),
            }),
        onError: (err) =>
            toastManager.add({
                type: 'error',
                title: t('dashboard:webhook_test_failed'),
                description: err.message,
            }),
    });

    return (
        <li className="flex items-center gap-3 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary">
                <WebhookIcon className="size-4 text-muted-foreground" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{webhook.name}</span>
                    <Badge variant="outline" size="sm">
                        {t(`dashboard:webhook_service_${webhook.service}`)}
                    </Badge>
                </span>
                <span className="truncate text-muted-foreground text-xs">
                    <span className="font-mono">{displayUrl(webhook.url)}</span>
                    {' · '}
                    {eventCount >= ActivityTypes.length
                        ? t('dashboard:webhook_all_events')
                        : t('dashboard:webhook_event_count', { count: eventCount })}
                </span>
            </div>
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full text-muted-foreground"
                aria-label={t('dashboard:webhook_send_test')}
                title={t('dashboard:webhook_send_test')}
                loading={test.isPending}
                onClick={() => test.mutate()}
            >
                <Send />
            </Button>
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full text-muted-foreground"
                aria-label={t('dashboard:edit_webhook')}
                onClick={onEdit}
            >
                <Pencil />
            </Button>
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full text-muted-foreground hover:text-destructive-foreground"
                aria-label={t('dashboard:delete_webhook')}
                onClick={onDelete}
            >
                <Trash2 />
            </Button>
        </li>
    );
}

export function WebhooksSection() {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [dialog, setDialog] = useState<{ webhook: WebhookResponse | null; key: number }>();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<WebhookResponse | null>(null);

    const {
        data: webhooks,
        isLoading,
        error,
    } = useApiQuery<WebhookResponse[]>(KEY, '/api/v1/webhooks');

    const openDialog = (webhook: WebhookResponse | null) => {
        setDialog({ webhook, key: Date.now() });
        setDialogOpen(true);
    };

    const remove = useMutation({
        mutationFn: (id: number) => api.delete(`/api/v1/webhooks/${id}`),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const addButton = (
        <Button className="rounded-full" onClick={() => openDialog(null)}>
            <Plus />
            {t('dashboard:add_webhook')}
        </Button>
    );

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <SettingsHeader
                    title={t('dashboard:section_webhooks')}
                    description={t('dashboard:webhooks_description')}
                />
                {!!webhooks?.length && addButton}
            </div>

            {isLoading ? (
                <LoadingState />
            ) : error || !webhooks ? (
                <ErrorState error={error ?? t('dashboard:error_loading_webhooks')} />
            ) : webhooks.length === 0 ? (
                <EmptyState title={t('dashboard:no_webhooks_yet')} icon={<WebhookIcon />}>
                    {addButton}
                </EmptyState>
            ) : (
                <SettingsCard>
                    <ul className="-my-3 divide-y">
                        {[...webhooks]
                            .sort((a, b) => a.name.localeCompare(b.name))
                            .map((webhook) => (
                                <WebhookRow
                                    key={webhook.id}
                                    webhook={webhook}
                                    onEdit={() => openDialog(webhook)}
                                    onDelete={() => setPendingDelete(webhook)}
                                />
                            ))}
                    </ul>
                </SettingsCard>
            )}

            {dialog && (
                <WebhookDialog
                    key={dialog.key}
                    open={dialogOpen}
                    onOpenChange={setDialogOpen}
                    webhook={dialog.webhook}
                />
            )}
            <ConfirmActionDialog
                open={!!pendingDelete}
                onOpenChange={(open) => !open && setPendingDelete(null)}
                title={t('dashboard:delete_webhook_confirm', { name: pendingDelete?.name })}
                description={t('dashboard:delete_webhook_description')}
                confirmLabel={t('common:confirm_delete')}
                onConfirm={() => pendingDelete && remove.mutate(pendingDelete.id)}
            />
        </>
    );
}
