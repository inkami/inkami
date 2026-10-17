import { FC, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, OctagonAlert, Plus, RefreshCw, Trash } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import Modal from '../../common/Modal';
import { ShelfAttributes } from '../../../../common/interfaces/ShelfAttributes';

async function request(method: string, url: string, body?: unknown) {
    const res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
        const data = await res.json().catch(() => null);
        const msg =
            data?.error ||
            (Array.isArray(data?.message) ? data.message.map((e: any) => e.msg).join(', ') : '');
        throw new Error(msg || `Request failed (${res.status})`);
    }
}

interface PendingDelete {
    title: string;
    url: string;
}

const ShelfCard: FC<{
    shelf: ShelfAttributes;
    onDelete: (pending: PendingDelete) => void;
}> = ({ shelf, onDelete }) => {
    const { t } = useTranslation(['common', 'dashboard']);
    const queryClient = useQueryClient();
    const [folderPath, setFolderPath] = useState('');

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ['shelves'] });

    const addFolder = useMutation({
        mutationFn: () =>
            request('POST', `/api/v1/shelves/${shelf.id}/folders`, { path: folderPath.trim() }),
        onSuccess: () => {
            setFolderPath('');
            invalidate();
        },
    });

    const toggleDefault = useMutation({
        mutationFn: (is_default: boolean) =>
            request('PATCH', `/api/v1/shelves/${shelf.id}`, { is_default }),
        onSuccess: invalidate,
    });

    return (
        <div className="card px-4 py-3 gap-3 settings-card-bg">
            <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">{shelf.name}</span>
                <div className="flex items-center gap-3">
                    <label className="label text-sm">
                        <input
                            type="checkbox"
                            className="input"
                            checked={shelf.is_default}
                            onChange={(e) => toggleDefault.mutate(e.target.checked)}
                        />
                        {t('dashboard:shelf_default')}
                    </label>
                    <button
                        className="btn-ghost"
                        aria-label={t('dashboard:delete_shelf')}
                        onClick={() =>
                            onDelete({
                                title: t('dashboard:delete_shelf_confirm', { name: shelf.name }),
                                url: `/api/v1/shelves/${shelf.id}`,
                            })
                        }
                    >
                        <Trash />
                    </button>
                </div>
            </div>

            {shelf.folders.length === 0 && (
                <span className="text-sm text-muted-foreground">
                    {t('dashboard:shelf_no_folders')}
                </span>
            )}

            {shelf.folders.map((folder) => (
                <div key={folder.id} className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className={folder.online ? 'badge-secondary' : 'badge-destructive'}>
                            {folder.online
                                ? t('dashboard:folder_online')
                                : t('dashboard:folder_offline')}
                        </span>
                        <code className="truncate">{folder.path}</code>
                        <span className="text-muted-foreground shrink-0">
                            {t('dashboard:folder_manga_count', { count: folder.mangaCount })}
                        </span>
                    </div>
                    <button
                        className="btn-sm-ghost"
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
                        <Trash />
                    </button>
                </div>
            ))}

            {addFolder.isError && (
                <div className="alert-destructive">
                    <OctagonAlert />
                    {(addFolder.error as Error).message}
                </div>
            )}

            <form
                className="flex gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (folderPath.trim()) addFolder.mutate();
                }}
            >
                <input
                    type="text"
                    className="input"
                    placeholder="/library/manga"
                    value={folderPath}
                    onChange={(e) => setFolderPath(e.target.value)}
                />
                <button
                    type="submit"
                    className="btn-outline"
                    disabled={!folderPath.trim() || addFolder.isPending}
                >
                    <FolderPlus />
                    {t('dashboard:add_folder')}
                </button>
            </form>
        </div>
    );
};

const ShelvesSection = () => {
    const { t } = useTranslation(['common', 'dashboard']);
    const queryClient = useQueryClient();
    const [name, setName] = useState('');
    const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

    const {
        data: shelves,
        isLoading,
        error,
    } = useApiQuery<ShelfAttributes[]>(['shelves'], '/api/v1/shelves');

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ['shelves'] });

    const createShelf = useMutation({
        mutationFn: () => request('POST', '/api/v1/shelves', { name: name.trim() }),
        onSuccess: () => {
            setName('');
            invalidate();
        },
    });

    const checkFolders = useMutation({
        mutationFn: () => request('POST', '/api/v1/shelves/check'),
        onSuccess: invalidate,
    });

    const deleteMutation = useMutation({
        mutationFn: (pending: PendingDelete) => request('DELETE', pending.url),
        onSuccess: () => {
            setPendingDelete(null);
            invalidate();
            queryClient.invalidateQueries({ queryKey: ['users'] });
        },
    });

    return (
        <section>
            <div className="flex items-center justify-between pb-3 mb-3 border-b-2 divider-color w-full">
                <h2 className="text-2xl font-semibold">{t('dashboard:section_shelves')}</h2>
                <button
                    className="btn-ghost"
                    onClick={() => checkFolders.mutate()}
                    disabled={checkFolders.isPending}
                >
                    <RefreshCw />
                    {t('dashboard:check_folders')}
                </button>
            </div>

            <p className="text-sm text-muted-foreground mb-3">
                {t('dashboard:shelves_description')}
            </p>

            {isLoading && <LoadingDisplay />}
            {!isLoading && (!shelves || error) && (
                <ErrorDisplay error={error || t('common:something_went_wrong')} />
            )}

            <div className="flex flex-col gap-3">
                {shelves?.map((shelf) => (
                    <ShelfCard key={shelf.id} shelf={shelf} onDelete={setPendingDelete} />
                ))}
            </div>

            {createShelf.isError && (
                <div className="alert-destructive mt-3">
                    <OctagonAlert />
                    {(createShelf.error as Error).message}
                </div>
            )}

            <form
                className="flex gap-2 mt-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) createShelf.mutate();
                }}
            >
                <input
                    type="text"
                    className="input"
                    placeholder={t('dashboard:shelf_name')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                <button
                    type="submit"
                    className="btn"
                    disabled={!name.trim() || createShelf.isPending}
                >
                    <Plus />
                    {t('dashboard:add_shelf')}
                </button>
            </form>

            {pendingDelete && (
                <Modal isOpen={!!pendingDelete} onClose={() => setPendingDelete(null)}>
                    {deleteMutation.isError && (
                        <div className="alert-destructive">
                            <OctagonAlert />
                            {(deleteMutation.error as Error).message}
                        </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                        <h2 className="text-lg font-semibold">{pendingDelete.title}</h2>
                        <p className="mb-1.5">{t('dashboard:shelf_delete_warning')}</p>
                        <div className="flex justify-end gap-3">
                            <button
                                className="btn-ghost"
                                onClick={() => setPendingDelete(null)}
                                disabled={deleteMutation.isPending}
                            >
                                {t('common:cancel')}
                            </button>
                            <button
                                className="btn-destructive"
                                onClick={() => deleteMutation.mutate(pendingDelete)}
                                disabled={deleteMutation.isPending}
                            >
                                {deleteMutation.isPending
                                    ? t('common:deleting')
                                    : t('common:confirm_delete')}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </section>
    );
};

export default ShelvesSection;
