import { SanitizedUserAttributes } from '../../../../common/interfaces/UserAttributes';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { FC, useCallback, useMemo, useState } from 'react';
import { OctagonAlert, Pencil, Trash, UserPlus } from 'lucide-react';
import { useApiQuery } from '../../../hooks/rq';
import Modal from '../../common/Modal';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ContentRatings } from '../../../../common/interfaces/MangaAttributes';
import { Trans, useTranslation } from 'react-i18next';
import ProfilePicture from '../../common/ProfilePicture';
import FileInput from '../../common/FileInput';
import { ShelfAttributes } from '../../../../common/interfaces/ShelfAttributes';

/** Checkbox list of all shelves for choosing which shelves a user can access. */
const ShelfPicker: FC<{
    value: number[];
    onChange: (value: number[]) => void;
    disabled?: boolean;
}> = ({ value, onChange, disabled }) => {
    const { t } = useTranslation(['dashboard']);
    const { data: shelves } = useApiQuery<ShelfAttributes[]>(['shelves'], '/api/v1/shelves');

    return (
        <fieldset
            className={'flex flex-col gap-1 ' + (disabled ? 'opacity-50 cursor-not-allowed' : '')}
            title={disabled ? t('dashboard:shelves_admin_tooltip') : ''}
            disabled={disabled}
        >
            <span className="text-sm">{t('dashboard:section_shelves')}</span>
            {shelves?.length === 0 && (
                <span className="text-sm text-muted-foreground">{t('dashboard:no_shelves')}</span>
            )}
            {shelves?.map((shelf) => (
                <label key={shelf.id} className="label text-sm">
                    <input
                        type="checkbox"
                        className="input"
                        checked={value.includes(shelf.id)}
                        onChange={(e) =>
                            onChange(
                                e.target.checked
                                    ? [...value, shelf.id]
                                    : value.filter((id) => id !== shelf.id)
                            )
                        }
                    />
                    {shelf.name}
                </label>
            ))}
        </fieldset>
    );
};

interface UserDisplayProps {
    user: SanitizedUserAttributes;
    isExpanded: boolean;
    onToggle: () => void;
}

async function patchUser(
    id: string | number,
    body: {
        username?: string;
        role?: 'user' | 'admin';
        max_content_rating?: string | null;
        shelf_ids?: number[];
    }
): Promise<SanitizedUserAttributes | null> {
    const res = await fetch(`/api/v1/users/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || `Failed to update user ${id}`);
    }
    if (res.status === 204) return null;

    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) return res.json();
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

async function deleteUser(id: string | number) {
    const res = await fetch(`/api/v1/users/${id}`, { method: 'DELETE' });
    if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error || `Failed to delete user ${id}`);
    }
    return true;
}

async function createUser(body: {
    username: string;
    password: string;
    role?: 'user' | 'admin';
    max_content_rating?: string;
    shelf_ids?: number[];
}): Promise<SanitizedUserAttributes> {
    const res = await fetch('/api/v1/users', {
        method: 'POST',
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
            `Failed to create user`;
        throw new Error(msg);
    }
    return parse();
}

async function uploadProfilePictureFile(id: string | number, file: File) {
    const form = new FormData();
    form.append('profile_picture', file);
    const res = await fetch(`/api/v1/users/${id}/profile-picture`, {
        method: 'POST',
        body: form,
    });
    if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error || `Failed to upload profile picture for user ${id}`);
    }

    return;
}

const UserDisplay: FC<UserDisplayProps> = ({ user }) => {
    const { t } = useTranslation(['common', 'dashboard']);
    const queryClient = useQueryClient();

    const [showEditModal, setShowEditModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [form, setForm] = useState(() => ({
        username: user.username ?? '',
        role: (user.role as 'user' | 'admin') ?? 'user',
        max_content_rating:
            (user as any).max_content_rating !== undefined &&
            (user as any).max_content_rating !== null
                ? String((user as any).max_content_rating)
                : null,
        shelf_ids: user.shelf_ids ?? [],
    }));

    const [editFile, setEditFile] = useState<File | null>(null);
    const [editPreview, setEditPreview] = useState<string | null>(null);

    const openEditModal = useCallback(() => {
        setForm({
            username: user.username ?? '',
            role: (user.role as 'user' | 'admin') ?? 'user',
            max_content_rating:
                (user as any).max_content_rating !== undefined &&
                (user as any).max_content_rating !== null
                    ? String((user as any).max_content_rating)
                    : null,
            shelf_ids: user.shelf_ids ?? [],
        });
        setEditFile(null);
        if (editPreview) URL.revokeObjectURL(editPreview);
        setEditPreview(null);
        setShowEditModal(true);
    }, [user, editPreview]);

    const closeEditModal = useCallback(() => {
        setShowEditModal(false);
        if (editPreview) URL.revokeObjectURL(editPreview);
        setEditPreview(null);
        setEditFile(null);
    }, [editPreview]);

    const openDeleteModal = useCallback(() => setShowDeleteModal(true), []);
    const closeDeleteModal = useCallback(() => setShowDeleteModal(false), []);

    const updateMutation = useMutation({
        mutationFn: async () => {
            await patchUser(user.id, {
                username: form.username?.trim() || undefined,
                role: form.role,
                max_content_rating:
                    form.max_content_rating === '' || form.max_content_rating === undefined
                        ? null
                        : String(form.max_content_rating).trim(),
                shelf_ids: form.shelf_ids,
            });

            if (editFile) await uploadProfilePictureFile(user.id, editFile);

            return true;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            closeEditModal();
        },
    });

    const deleteMutation = useMutation({
        mutationFn: () => deleteUser(user.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            closeDeleteModal();
        },
    });

    const isSaving = updateMutation.isPending;
    const isDeleting = deleteMutation.isPending;

    const roleBadge = useMemo(
        () =>
            user.role === 'admin' ? (
                <span className="badge-destructive text-xs">{t('common:role_admin')}</span>
            ) : null,
        [user.role]
    );

    return (
        <div className="card px-4 py-3 gap-3 settings-card-bg flex flex-row items-center justify-between">
            <div className="flex items-center gap-3">
                <ProfilePicture
                    profile_picture={`/api/v1/users/${user.id}/profile-picture?ts=${new Date().getTime()}`}
                    username={user.username}
                    height={8}
                />
                <span>{user.username}</span>
                {roleBadge}
            </div>

            <div className="flex flex-row gap-1">
                <button
                    className="btn-ghost"
                    onClick={openEditModal}
                    aria-label={t('dashboard:edit_user')}
                >
                    <Pencil />
                </button>
                <button
                    className="btn-ghost"
                    onClick={openDeleteModal}
                    aria-label={t('dashboard:delete_user')}
                >
                    <Trash />
                </button>
            </div>

            {/* Edit Modal */}
            {showEditModal && (
                <Modal isOpen={showEditModal} onClose={closeEditModal}>
                    <div>
                        <h2 className="text-lg font-semibold mb-3">{t('dashboard:edit_user')}</h2>

                        {updateMutation.isError && (
                            <div className="alert-destructive mb-3">
                                <OctagonAlert />
                                {(updateMutation.error as Error)?.message ||
                                    t('dashboard:failed_to_save_changes')}
                            </div>
                        )}

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                updateMutation.mutate();
                            }}
                        >
                            <div className="flex flex-col gap-5">
                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">{t('dashboard:username')}</span>
                                    <input
                                        type="text"
                                        value={form.username}
                                        onChange={(e) =>
                                            setForm((f) => ({ ...f, username: e.target.value }))
                                        }
                                        className="input"
                                        required
                                    />
                                </label>

                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">
                                        {t('dashboard:profile_picture')}
                                    </span>
                                    <FileInput
                                        onImageUpload={(e) => {
                                            const f = e.target.files?.[0] || null;
                                            setEditFile(f);
                                            if (editPreview) URL.revokeObjectURL(editPreview);
                                            setEditPreview(f ? URL.createObjectURL(f) : null);
                                        }}
                                    />
                                </label>

                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">{t('dashboard:role')}</span>
                                    <select
                                        value={form.role}
                                        onChange={(e) =>
                                            setForm((f) => ({
                                                ...f,
                                                role: e.target.value as 'user' | 'admin',
                                            }))
                                        }
                                        className="select w-full"
                                    >
                                        <option value="user">{t('common:role_user')}</option>
                                        <option value="admin">{t('common:role_admin')}</option>
                                    </select>
                                </label>

                                <label
                                    className={
                                        'flex flex-col gap-1 ' +
                                        (form.role === 'admin'
                                            ? 'opacity-50 cursor-not-allowed'
                                            : '')
                                    }
                                    title={
                                        form.role === 'admin'
                                            ? t('dashboard:max_content_rating_admin_tooltip')
                                            : ''
                                    }
                                >
                                    <span className="text-sm">
                                        {t('dashboard:max_content_rating')}
                                    </span>
                                    <select
                                        value={form.max_content_rating || ''}
                                        onChange={(e) =>
                                            setForm((f) => ({
                                                ...f,
                                                max_content_rating: e.target.value,
                                            }))
                                        }
                                        className="select w-full"
                                        disabled={form.role === 'admin'}
                                    >
                                        {ContentRatings.map((rating) => (
                                            <option key={rating} value={rating}>
                                                {t(`common:content_rating_${rating}`)}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <ShelfPicker
                                    value={form.shelf_ids}
                                    onChange={(shelf_ids) => setForm((f) => ({ ...f, shelf_ids }))}
                                    disabled={form.role === 'admin'}
                                />
                            </div>

                            <div className="flex justify-end gap-3 mt-4">
                                <button
                                    type="button"
                                    className="btn-ghost"
                                    onClick={closeEditModal}
                                    disabled={isSaving}
                                >
                                    {t('common:cancel')}
                                </button>
                                <button type="submit" className="btn" disabled={isSaving}>
                                    {isSaving ? t('common:saving') : t('common:save_changes')}
                                </button>
                            </div>
                        </form>
                    </div>
                </Modal>
            )}

            {showDeleteModal && (
                <Modal isOpen={showDeleteModal} onClose={closeDeleteModal}>
                    {deleteMutation.isError && (
                        <div className="alert-destructive">
                            <OctagonAlert />
                            {(deleteMutation.error as Error)?.message ||
                                t('common:something_went_wrong')}
                        </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <h2 className="text-lg font-semibold">{t('dashboard:delete_user')}</h2>
                        <p className="mb-1.5">
                            <Trans
                                i18nKey="dashboard:are_you_sure_to_delete_user"
                                values={{ username: user.username }}
                                components={{ bold: <span className="font-semibold" /> }}
                            />
                        </p>
                        <div className="flex justify-end gap-3">
                            <button
                                className="btn-ghost"
                                onClick={closeDeleteModal}
                                disabled={isDeleting}
                            >
                                {t('common:cancel')}
                            </button>
                            <button
                                className="btn-destructive"
                                onClick={() => deleteMutation.mutate()}
                                disabled={isDeleting}
                            >
                                {isDeleting ? t('common:deleting') : t('common:confirm_delete')}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
};

const UserManagementSection = () => {
    const { t } = useTranslation(['dashboard']);
    const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
    const queryClient = useQueryClient();

    const {
        data: users,
        isLoading: usersLoading,
        error: usersError,
    } = useApiQuery<SanitizedUserAttributes[]>(['users'], '/api/v1/users');

    const [showAddModal, setShowAddModal] = useState(false);
    const openAddModal = () => setShowAddModal(true);
    const closeAddModal = () => setShowAddModal(false);

    const [addForm, setAddForm] = useState<{
        username: string;
        password: string;
        role: 'user' | 'admin';
        max_content_rating: string;
        shelf_ids: number[];
    }>({
        username: '',
        password: '',
        role: 'user',
        max_content_rating: 'pornographic',
        shelf_ids: [],
    });

    const [addFile, setAddFile] = useState<File | null>(null);
    const [addPreview, setAddPreview] = useState<string | null>(null);

    const addMutation = useMutation({
        mutationFn: async () => {
            const created = await createUser({
                username: addForm.username.trim(),
                password: addForm.password,
                role: addForm.role,
                shelf_ids: addForm.shelf_ids,
                ...(addForm.max_content_rating
                    ? { max_content_rating: String(addForm.max_content_rating) }
                    : {}),
            });

            if (addFile) {
                await uploadProfilePictureFile(created.id, addFile);
            }

            return created;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            closeAddModal();
            setAddForm({
                username: '',
                password: '',
                role: 'user',
                max_content_rating: '',
                shelf_ids: [],
            });
            if (addPreview) URL.revokeObjectURL(addPreview);
            setAddPreview(null);
            setAddFile(null);
        },
    });

    const isCreating = addMutation.isPending;

    const usernameValid = /^[a-zA-Z0-9_]+$/.test(addForm.username) && addForm.username.length >= 1;
    const passwordValid = addForm.password.length >= 3;
    const canSubmit = usernameValid && passwordValid && !isCreating;

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_users')}
            </h2>

            {usersLoading && <LoadingDisplay />}

            {!usersLoading && (!users || usersError) && (
                <ErrorDisplay error={usersError || t('dashboard:error_loading_users')} />
            )}

            <div className="flex flex-col gap-3">
                {users &&
                    users.map((user, index) => (
                        <UserDisplay
                            key={user.id}
                            user={user}
                            isExpanded={expandedIndex === index}
                            onToggle={() =>
                                setExpandedIndex(expandedIndex === index ? null : index)
                            }
                        />
                    ))}
            </div>

            <button className="btn mt-3" onClick={openAddModal}>
                <UserPlus className="w-4 h-4" />
                {t('dashboard:add_user')}
            </button>

            {/* Add User Modal */}
            {showAddModal && (
                <Modal isOpen={showAddModal} onClose={closeAddModal}>
                    <div>
                        <h2 className="text-lg font-semibold mb-3">{t('dashboard:add_user')}</h2>

                        {addMutation.isError && (
                            <div className="alert-destructive mb-3">
                                <OctagonAlert />
                                {(addMutation.error as Error)?.message ||
                                    t('common:something_went_wrong')}
                            </div>
                        )}

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (canSubmit) addMutation.mutate();
                            }}
                        >
                            <div className="flex flex-col gap-5">
                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">{t('dashboard:username')}</span>
                                    <input
                                        type="text"
                                        value={addForm.username}
                                        onChange={(e) =>
                                            setAddForm((f) => ({ ...f, username: e.target.value }))
                                        }
                                        className="input"
                                        required
                                    />
                                    {!usernameValid && addForm.username.length > 0 && (
                                        <span className="text-xs text-destructive">
                                            {t('dashboard:username_rules')}
                                        </span>
                                    )}
                                </label>

                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">{t('dashboard:password')}</span>
                                    <input
                                        type="password"
                                        value={addForm.password}
                                        onChange={(e) =>
                                            setAddForm((f) => ({ ...f, password: e.target.value }))
                                        }
                                        className="input"
                                        required
                                        minLength={3}
                                    />
                                    {!passwordValid && addForm.password.length > 0 && (
                                        <span className="text-xs text-destructive">
                                            {t('dashboard:password_min_length')}
                                        </span>
                                    )}
                                </label>

                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">
                                        {t('dashboard:profile_picture')}
                                    </span>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="file-input"
                                        onChange={(e) => {
                                            const f = e.target.files?.[0] || null;
                                            setAddFile(f);
                                            if (addPreview) URL.revokeObjectURL(addPreview);
                                            setAddPreview(f ? URL.createObjectURL(f) : null);
                                        }}
                                    />
                                    {addPreview && (
                                        <img
                                            src={addPreview}
                                            alt="preview"
                                            className="max-h-32 mt-2 rounded-md"
                                        />
                                    )}
                                </label>

                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">{t('dashboard:role')}</span>
                                    <select
                                        value={addForm.role}
                                        onChange={(e) =>
                                            setAddForm((f) => ({
                                                ...f,
                                                role: e.target.value as 'user' | 'admin',
                                            }))
                                        }
                                        className="select w-full"
                                    >
                                        <option value="user">{t('common:role_user')}</option>
                                        <option value="admin">{t('common:role_admin')}</option>
                                    </select>
                                </label>

                                <label
                                    className={
                                        'flex flex-col gap-1 ' +
                                        (addForm.role === 'admin'
                                            ? 'opacity-50 cursor-not-allowed'
                                            : '')
                                    }
                                    title={
                                        addForm.role === 'admin'
                                            ? t('dashboard:max_content_rating_admin_tooltip')
                                            : ''
                                    }
                                >
                                    <span className="text-sm">
                                        {t('dashboard:max_content_rating')}
                                    </span>
                                    <select
                                        value={addForm.max_content_rating}
                                        onChange={(e) =>
                                            setAddForm((f) => ({
                                                ...f,
                                                max_content_rating: e.target.value,
                                            }))
                                        }
                                        className="select w-full"
                                        disabled={addForm.role === 'admin'}
                                    >
                                        {ContentRatings.map((rating) => (
                                            <option key={rating} value={rating}>
                                                {t(`common:content_rating_${rating}`)}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <ShelfPicker
                                    value={addForm.shelf_ids}
                                    onChange={(shelf_ids) =>
                                        setAddForm((f) => ({ ...f, shelf_ids }))
                                    }
                                    disabled={addForm.role === 'admin'}
                                />
                            </div>

                            <div className="flex justify-end gap-3 mt-4">
                                <button
                                    type="button"
                                    className="btn-ghost"
                                    onClick={closeAddModal}
                                    disabled={isCreating}
                                >
                                    {t('common:cancel')}
                                </button>
                                <button type="submit" className="btn" disabled={!canSubmit}>
                                    {isCreating ? t('common:saving') : t('dashboard:add_user')}
                                </button>
                            </div>
                        </form>
                    </div>
                </Modal>
            )}
        </section>
    );
};

export default UserManagementSection;
