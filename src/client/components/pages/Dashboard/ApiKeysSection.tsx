import { useTranslation } from 'react-i18next';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { useApiQuery } from '../../../hooks/rq';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { ApiKey } from '../../../../common/interfaces/ApiKeyAttributes';
import { Check, CircleQuestionMark, ClipboardCopy, KeyRound, Plus, Trash } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import Modal from '../../common/Modal';

async function createApiKey(name: string): Promise<{ apiKey: string }> {
    const res = await fetch('/api/v1/apikeys/' + name, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
    });

    const ct = res.headers.get('content-type') || '';
    const parse = async () =>
        ct.includes('application/json') ? res.json() : JSON.parse(await res.text());

    if (!res.ok) {
        const data = await parse().catch(() => ({}));
        const msg =
            (data?.error as string) ||
            (Array.isArray(data?.message) ? data.message.map((e: any) => e.msg).join(', ') : '') ||
            `Failed to create API key`;
        throw new Error(msg);
    }

    return parse();
}

async function deleteApiKey(id: number): Promise<void> {
    const res = await fetch('/api/v1/apikeys/' + id, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
    });

    if (!res.ok) {
        const data = await res.json();
        const msg =
            (data?.error as string) ||
            (Array.isArray(data?.message) ? data.message.map((e: any) => e.msg).join(', ') : '') ||
            `Failed to delete API key`;
        throw new Error(msg);
    }
}

const ApiKeysSection = () => {
    const queryClient = useQueryClient();
    const { t } = useTranslation(['common', 'dashboard']);
    const { data: user } = useCurrentUser();

    const [addModalOpen, setAddModalOpen] = useState(false);
    const [revokeModalOpen, setRevokeModalOpen] = useState(false);
    const [newApiKeyName, setNewApiKeyName] = useState('');
    const [createdKey, setCreatedKey] = useState<string | null>(null);
    const [selectedKeyId, setSelectedKeyId] = useState<number | null>(null);
    const [copiedKey, setCopiedKey] = useState<boolean>(false);

    const openAddModal = () => setAddModalOpen(true);
    const closeAddModal = () => setAddModalOpen(false);
    const openRevokeModal = (keyId: number) => {
        setSelectedKeyId(keyId);
        setRevokeModalOpen(true);
    };
    const closeRevokeModal = () => {
        setSelectedKeyId(null);
        setRevokeModalOpen(false);
    };

    const {
        data: apiKeys,
        isLoading,
        isError,
    } = useApiQuery<ApiKey[]>(['apiKeys', user?.id], '/api/v1/apikeys/me');

    const addMutation = useMutation({
        mutationFn: () => createApiKey(newApiKeyName),
        onSuccess: (data) => {
            setCreatedKey(data.apiKey);
            queryClient.invalidateQueries({ queryKey: ['apiKeys', user?.id] });
            setNewApiKeyName('');
            closeAddModal();
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => deleteApiKey(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['apiKeys', user?.id] });
        },
    });

    if (isLoading) {
        return (
            <section>
                <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                    {t('dashboard:section_api_keys')}
                </h2>
                <LoadingDisplay />
            </section>
        );
    }

    if (isError) {
        return (
            <section>
                <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                    {t('dashboard:section_api_keys')}
                </h2>
                <ErrorDisplay error={t('failed_to_load_api_keys')} />
            </section>
        );
    }

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_api_keys')}
            </h2>

            {!apiKeys || apiKeys.length === 0 ? (
                <div className="flex flex-col items-center justify-center">
                    <ErrorDisplay
                        error={t('dashboard:no_api_keys')}
                        icon={<CircleQuestionMark className="h-9 w-9" />}
                        className="mb-3 mt-12"
                    />
                    <button className="btn" onClick={openAddModal}>
                        <Plus />
                        {t('dashboard:create_api_key')}
                    </button>
                </div>
            ) : (
                <>
                    <div className="flex flex-col gap-3">
                        {apiKeys.map((key) => (
                            <div
                                key={key.id}
                                className="card settings-card-bg p-3 px-4 flex flex-col md:flex-row md:justify-between md:items-center"
                            >
                                <h4 className="font-semibold flex items-center gap-3">
                                    <KeyRound className="h-5 w-5" />
                                    {key.name}
                                </h4>
                                <button
                                    className="btn-destructive"
                                    onClick={() => openRevokeModal(key.id)}
                                    title={t('dashboard:revoke_api_key')}
                                >
                                    <Trash />
                                    <span>{t('dashboard:revoke_api_key')}</span>
                                </button>
                            </div>
                        ))}
                    </div>
                    <button className="btn mt-3" onClick={openAddModal}>
                        <Plus />
                        {t('dashboard:create_api_key')}
                    </button>
                </>
            )}

            <Modal isOpen={addModalOpen} onClose={closeAddModal}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        addMutation.mutate();
                    }}
                >
                    <h3 className="text-xl">{t('dashboard:create_api_key')}</h3>
                    {addMutation.isError && (
                        <ErrorDisplay error={t('dashboard:failed_to_save_changes')} />
                    )}
                    <p className="text-sm text-muted-foreground">
                        {t('dashboard:api_key_create_warning')}
                    </p>
                    <input
                        type="text"
                        className="input"
                        value={newApiKeyName}
                        onChange={(e) => setNewApiKeyName(e.target.value)}
                        placeholder={t('dashboard:api_key_name')}
                        autoFocus
                        required
                    />
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" className="btn-secondary" onClick={closeAddModal}>
                            {t('common:cancel')}
                        </button>
                        <button type="submit" className="btn">
                            {t('dashboard:create_api_key')}
                        </button>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={!!createdKey} onClose={() => setCreatedKey(null)}>
                <div className="space-y-3">
                    <h3 className="text-xl">{t('dashboard:your_new_api_key')}</h3>
                    <p className="text-sm text-muted-foreground">
                        {t('dashboard:copy_now_shown_once')}
                    </p>
                    <div className="flex items-center gap-3 w-full">
                        <input
                            type="text"
                            className="input grow"
                            value={createdKey ?? ''}
                            readOnly
                            onClick={(e) => {
                                e.currentTarget.select();
                            }}
                        />
                        <button
                            className="btn-secondary"
                            onClick={async () => {
                                try {
                                    await navigator.clipboard.writeText(createdKey!);
                                    setCopiedKey(true);
                                    setTimeout(() => setCopiedKey(false), 2000);
                                } catch {
                                    // ignore
                                }
                            }}
                        >
                            {copiedKey ? <Check /> : <ClipboardCopy />}
                        </button>
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button className="btn" onClick={() => setCreatedKey(null)}>
                            {t('common:done')}
                        </button>
                    </div>
                </div>
            </Modal>

            <Modal isOpen={revokeModalOpen} onClose={closeRevokeModal}>
                <div className="space-y-3">
                    <h3 className="text-xl">{t('dashboard:revoke_api_key')}</h3>
                    <p className="text-sm text-muted-foreground">
                        {t('dashboard:are_you_sure_to_revoke_api_key')}
                    </p>
                    <div className="flex items-center gap-3 justify-end">
                        <button className="btn-secondary" onClick={closeRevokeModal}>
                            {t('common:cancel')}
                        </button>
                        <button
                            className="btn-destructive"
                            onClick={() => {
                                if (!selectedKeyId) return;
                                deleteMutation.mutate(selectedKeyId);
                                closeRevokeModal();
                            }}
                        >
                            {t('common:revoke')}
                        </button>
                    </div>
                </div>
            </Modal>
        </section>
    );
};

export default ApiKeysSection;
