import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert, Folder, FolderPlus, Library, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { ShelfAttributes } from '@inkami/shared/interfaces/ShelfAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import { Switch } from '@/components/ui/switch';
import { toastManager } from '@/components/ui/toast';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { ConfirmActionDialog } from '@/components/pages/settings/ConfirmActionDialog';
import { SettingsCard, SettingsHeader } from '@/components/pages/settings/SettingsCard';
import { cn } from '@/lib/utils';
import { FolderPickerDialog } from './FolderPickerDialog';

const KEY = ['shelves'];

interface PendingDelete {
    title: string;
    url: string;
}

function CreateShelfDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [name, setName] = useState('');

    const create = useMutation({
        mutationFn: () => api.post('/api/v1/shelves', { name: name.trim() }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: KEY });
            close();
        },
    });

    const close = () => {
        onOpenChange(false);
        setName('');
        create.reset();
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && close()}>
            <DialogPopup className="sm:max-w-md">
                <Form
                    className="contents"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (name.trim()) create.mutate();
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{t('dashboard:add_shelf')}</DialogTitle>
                        <DialogDescription>
                            {t('dashboard:add_shelf_description')}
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
                            <FieldLabel>{t('dashboard:shelf_name')}</FieldLabel>
                            <Input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Series"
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
                            {t('dashboard:add_shelf')}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogPopup>
        </Dialog>
    );
}

function ShelfCard({
    shelf,
    onDelete,
}: {
    shelf: ShelfAttributes;
    onDelete: (pending: PendingDelete) => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [pickerOpen, setPickerOpen] = useState(false);
    const invalidate = () => queryClient.invalidateQueries({ queryKey: KEY });

    const addFolder = useMutation({
        mutationFn: (path: string) => api.post(`/api/v1/shelves/${shelf.id}/folders`, { path }),
        onSuccess: () => {
            setPickerOpen(false);
            void invalidate();
        },
    });

    const toggleDefault = useMutation({
        mutationFn: (is_default: boolean) =>
            api.patch(`/api/v1/shelves/${shelf.id}`, { is_default }),
        onSettled: invalidate,
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const switchId = `shelf-default-${shelf.id}`;

    return (
        <SettingsCard
            icon={<Library />}
            title={shelf.name}
            action={
                <Button
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full text-muted-foreground hover:text-destructive-foreground"
                    aria-label={t('dashboard:delete_shelf')}
                    onClick={() =>
                        onDelete({
                            title: t('dashboard:delete_shelf_confirm', { name: shelf.name }),
                            url: `/api/v1/shelves/${shelf.id}`,
                        })
                    }
                >
                    <Trash2 />
                </Button>
            }
        >
            <label
                htmlFor={switchId}
                className="flex items-center justify-between gap-4 rounded-2xl bg-muted/50 px-4 py-3 text-sm"
            >
                <span className="font-medium">{t('dashboard:shelf_default')}</span>
                <Switch
                    id={switchId}
                    checked={toggleDefault.isPending ? toggleDefault.variables : shelf.is_default}
                    onCheckedChange={(v) => toggleDefault.mutate(v)}
                />
            </label>

            {shelf.folders.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t('dashboard:shelf_no_folders')}</p>
            ) : (
                <ul className="-my-1 divide-y">
                    {shelf.folders.map((folder) => (
                        <li key={folder.id} className="flex items-center gap-3 py-2.5">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary">
                                <Folder className="size-4 text-muted-foreground" />
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <code className="truncate font-mono text-sm" title={folder.path}>
                                    {folder.path}
                                </code>
                                <span className="flex items-center gap-2 text-muted-foreground text-xs">
                                    <Badge variant={folder.online ? 'success' : 'error'} size="sm">
                                        {folder.online
                                            ? t('dashboard:folder_online')
                                            : t('dashboard:folder_offline')}
                                    </Badge>
                                    {t('dashboard:folder_series_count', {
                                        count: folder.seriesCount,
                                    })}
                                </span>
                            </div>
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                className="rounded-full text-muted-foreground hover:text-destructive-foreground"
                                aria-label={t('dashboard:remove_folder')}
                                onClick={() =>
                                    onDelete({
                                        title: t('dashboard:remove_folder_confirm', {
                                            path: folder.path,
                                        }),
                                        url: `/api/v1/shelves/${shelf.id}/folders/${folder.id}`,
                                    })
                                }
                            >
                                <Trash2 />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}

            <Button
                variant="outline"
                className="self-start rounded-full"
                onClick={() => {
                    addFolder.reset();
                    setPickerOpen(true);
                }}
            >
                <FolderPlus />
                {t('dashboard:add_folder')}
            </Button>

            <FolderPickerDialog
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                shelfName={shelf.name}
                onSelect={(path) => addFolder.mutate(path)}
                pending={addFolder.isPending}
                error={addFolder.error}
            />
        </SettingsCard>
    );
}

export function ShelvesSection({ embedded = false }: { embedded?: boolean }) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [createOpen, setCreateOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

    const {
        data: shelves,
        isLoading,
        error,
    } = useApiQuery<ShelfAttributes[]>(KEY, '/api/v1/shelves');

    const checkFolders = useMutation({
        mutationFn: () => api.post('/api/v1/shelves/check'),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const remove = useMutation({
        mutationFn: (pending: PendingDelete) => api.delete(pending.url),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: KEY });
            void queryClient.invalidateQueries({ queryKey: ['users'] });
        },
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const createButton = (
        <Button className="rounded-full" onClick={() => setCreateOpen(true)}>
            <Plus />
            {t('dashboard:add_shelf')}
        </Button>
    );

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                {!embedded && (
                    <SettingsHeader
                        title={t('dashboard:section_shelves')}
                        description={t('dashboard:shelves_description')}
                    />
                )}
                {!!shelves?.length && (
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            className="rounded-full"
                            loading={checkFolders.isPending}
                            onClick={() => checkFolders.mutate()}
                        >
                            <RefreshCw />
                            {t('dashboard:check_folders')}
                        </Button>
                        {createButton}
                    </div>
                )}
            </div>

            {isLoading ? (
                <LoadingState />
            ) : error || !shelves ? (
                <ErrorState error={error ?? t('common:something_went_wrong')} />
            ) : shelves.length === 0 ? (
                <EmptyState title={t('dashboard:no_shelves_yet')} icon={<Library />}>
                    {createButton}
                </EmptyState>
            ) : (
                <div className={cn('grid items-start gap-6', !embedded && 'xl:grid-cols-2')}>
                    {shelves.map((shelf) => (
                        <ShelfCard key={shelf.id} shelf={shelf} onDelete={setPendingDelete} />
                    ))}
                </div>
            )}

            <CreateShelfDialog open={createOpen} onOpenChange={setCreateOpen} />
            <ConfirmActionDialog
                open={!!pendingDelete}
                onOpenChange={(open) => !open && setPendingDelete(null)}
                title={pendingDelete?.title ?? ''}
                description={t('dashboard:shelf_delete_warning')}
                confirmLabel={t('common:confirm_delete')}
                onConfirm={() => pendingDelete && remove.mutate(pendingDelete)}
            />
        </>
    );
}
