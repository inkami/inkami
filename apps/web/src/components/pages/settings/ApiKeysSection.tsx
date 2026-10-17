import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, CircleAlert, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import type { ApiKey } from '@inkami/shared/interfaces/ApiKeyAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import { toastManager } from '@/components/ui/toast';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { ConfirmActionDialog } from './ConfirmActionDialog';
import { SettingsCard, SettingsHeader } from './SettingsCard';

const KEY = ['apiKeys'];

function CreateKeyDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [name, setName] = useState('');
    const [created, setCreated] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const create = useMutation({
        mutationFn: () =>
            api.post<{ apiKey: string }>(`/api/v1/apikeys/${encodeURIComponent(name.trim())}`),
        onSuccess: (data) => {
            setCreated(data.apiKey);
            void queryClient.invalidateQueries({ queryKey: KEY });
        },
    });

    const close = () => {
        onOpenChange(false);
        setName('');
        setCreated(null);
        setCopied(false);
        create.reset();
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && close()}>
            <DialogPopup className="sm:max-w-md">
                {created ? (
                    <>
                        <DialogHeader>
                            <DialogTitle>{t('dashboard:your_new_api_key')}</DialogTitle>
                            <DialogDescription>
                                {t('dashboard:copy_now_shown_once')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogPanel className="flex items-center gap-1.5">
                            <Input
                                readOnly
                                value={created}
                                className="flex-1 font-mono"
                                onFocus={(e) => e.currentTarget.select()}
                                aria-label={t('dashboard:your_new_api_key')}
                            />
                            <Button
                                variant="outline"
                                size="icon"
                                className="rounded-full"
                                onClick={async () => {
                                    await navigator.clipboard.writeText(created);
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2000);
                                }}
                                aria-label={copied ? t('common:copied') : t('common:copy')}
                            >
                                {copied ? <Check /> : <Copy />}
                            </Button>
                        </DialogPanel>
                        <DialogFooter>
                            <Button onClick={close}>{t('common:done')}</Button>
                        </DialogFooter>
                    </>
                ) : (
                    <Form
                        className="contents"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (name.trim()) create.mutate();
                        }}
                    >
                        <DialogHeader>
                            <DialogTitle>{t('dashboard:create_api_key')}</DialogTitle>
                            <DialogDescription>
                                {t('dashboard:api_key_create_warning')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogPanel className="flex flex-col gap-4">
                            {create.error && (
                                <Alert variant="error">
                                    <CircleAlert />
                                    <AlertDescription>{create.error.message}</AlertDescription>
                                </Alert>
                            )}
                            <Field>
                                <FieldLabel>{t('dashboard:api_key_name')}</FieldLabel>
                                <Input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    autoFocus
                                    required
                                />
                            </Field>
                        </DialogPanel>
                        <DialogFooter>
                            <DialogClose render={<Button variant="ghost" />}>
                                {t('common:cancel')}
                            </DialogClose>
                            <Button type="submit" loading={create.isPending}>
                                {t('dashboard:create_api_key')}
                            </Button>
                        </DialogFooter>
                    </Form>
                )}
            </DialogPopup>
        </Dialog>
    );
}

export function ApiKeysSection() {
    const { t, i18n } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [createOpen, setCreateOpen] = useState(false);
    const [revoking, setRevoking] = useState<ApiKey | null>(null);

    const { data: keys, isLoading, error } = useApiQuery<ApiKey[]>(KEY, '/api/v1/apikeys/me');

    const revoke = useMutation({
        mutationFn: (id: number) => api.delete(`/api/v1/apikeys/${id}`),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: KEY }),
        onError: (err: Error) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const createButton = (
        <Button className="rounded-full" onClick={() => setCreateOpen(true)}>
            <Plus />
            {t('dashboard:create_api_key')}
        </Button>
    );

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <SettingsHeader title={t('dashboard:section_api_keys')} />
                {!!keys?.length && createButton}
            </div>

            {isLoading ? (
                <LoadingState />
            ) : error ? (
                <ErrorState error={t('dashboard:failed_to_load_api_keys')} />
            ) : !keys?.length ? (
                <EmptyState title={t('dashboard:no_api_keys')} icon={<KeyRound />}>
                    {createButton}
                </EmptyState>
            ) : (
                <SettingsCard className="gap-0 p-2 sm:p-2">
                    <ul className="divide-y">
                        {keys.map((key) => (
                            <li key={key.id} className="flex items-center gap-4 px-3 py-3">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary">
                                    <KeyRound className="size-4.5" />
                                </span>
                                <div className="flex min-w-0 flex-1 flex-col">
                                    <span className="truncate font-medium">{key.name}</span>
                                    <span className="text-muted-foreground text-xs">
                                        {new Date(key.created_at).toLocaleDateString(
                                            i18n.resolvedLanguage,
                                            { dateStyle: 'medium' }
                                        )}
                                    </span>
                                </div>
                                <Button
                                    variant="destructive-outline"
                                    size="sm"
                                    className="rounded-full"
                                    onClick={() => setRevoking(key)}
                                >
                                    <Trash2 />
                                    <span className="max-sm:hidden">
                                        {t('dashboard:revoke_api_key')}
                                    </span>
                                </Button>
                            </li>
                        ))}
                    </ul>
                </SettingsCard>
            )}

            <CreateKeyDialog open={createOpen} onOpenChange={setCreateOpen} />
            <ConfirmActionDialog
                open={!!revoking}
                onOpenChange={(open) => !open && setRevoking(null)}
                title={t('dashboard:revoke_api_key')}
                description={t('dashboard:are_you_sure_to_revoke_api_key')}
                confirmLabel={t('common:revoke')}
                onConfirm={() => revoking && revoke.mutate(revoking.id)}
            />
        </>
    );
}
