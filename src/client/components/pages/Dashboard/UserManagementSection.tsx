import { SanitizedUserAttributes } from '../../../../common/interfaces/UserAttributes';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { FC, useCallback, useMemo, useState } from 'react';
import { OctagonAlert, Pencil, Trash, User, UserPlus } from 'lucide-react';
import { useApiQuery } from '../../../hooks/rq';
import Modal from '../../common/Modal';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ContentRatings } from '../../../../common/interfaces/MangaAttributes';

interface UserDisplayProps {
    user: SanitizedUserAttributes;
    isExpanded: boolean;
    onToggle: () => void;
}

async function patchUser(
    id: string | number,
    body: {
        username?: string;
        profile_picture?: string | null;
        role?: 'user' | 'admin';
        max_content_rating?: string | null;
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
    if (ct.includes('application/json')) {
        return res.json();
    }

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

const UserDisplay: FC<UserDisplayProps> = ({ user }) => {
    const queryClient = useQueryClient();

    const [showEditModal, setShowEditModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [form, setForm] = useState(() => ({
        username: user.username ?? '',
        profile_picture: (user as any).profile_picture || undefined,
        role: (user.role as 'user' | 'admin') ?? 'user',
        max_content_rating:
            (user as any).max_content_rating !== undefined &&
            (user as any).max_content_rating !== null
                ? String((user as any).max_content_rating)
                : null,
    }));

    const openEditModal = useCallback(() => {
        setForm({
            username: user.username ?? '',
            profile_picture: (user as any).profile_picture ?? '',
            role: (user.role as 'user' | 'admin') ?? 'user',
            max_content_rating:
                (user as any).max_content_rating !== undefined &&
                (user as any).max_content_rating !== null
                    ? String((user as any).max_content_rating)
                    : null,
        });
        setShowEditModal(true);
    }, [user]);
    const closeEditModal = useCallback(() => setShowEditModal(false), []);
    const openDeleteModal = useCallback(() => setShowDeleteModal(true), []);
    const closeDeleteModal = useCallback(() => setShowDeleteModal(false), []);

    const updateMutation = useMutation({
        mutationFn: () =>
            patchUser(user.id, {
                username: form.username?.trim() || undefined,
                profile_picture:
                    form.profile_picture?.trim() === ''
                        ? null
                        : (form.profile_picture?.trim() as string),
                role: form.role,
                max_content_rating:
                    form.max_content_rating === '' || form.max_content_rating === undefined
                        ? null
                        : String(form.max_content_rating).trim(),
            }),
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
            user.role === 'admin' ? <span className="badge-destructive text-xs">Admin</span> : null,
        [user.role]
    );

    return (
        <div className="card px-4 py-3 gap-3 bg-secondary/70 flex flex-row items-center justify-between">
            <div className="flex items-center gap-3">
                {user.profile_picture ? (
                    <img
                        src={user.profile_picture}
                        alt="Profile"
                        className="w-8 h-8 rounded-full"
                    />
                ) : (
                    <div className="w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center">
                        <User className="text-gray-600 w-5 h-5" />
                    </div>
                )}
                <span>{user.username}</span>
                {roleBadge}
            </div>

            <div className="flex flex-row gap-1">
                <button className="btn-ghost" onClick={openEditModal} aria-label="Edit user">
                    <Pencil />
                </button>
                <button className="btn-ghost" onClick={openDeleteModal} aria-label="Delete user">
                    <Trash />
                </button>
            </div>

            {/* Edit Modal */}
            {showEditModal && (
                <Modal isOpen={showEditModal} onClose={closeEditModal}>
                    <div>
                        <h2 className="text-lg font-semibold mb-3">Edit User</h2>

                        {updateMutation.isError && (
                            <div className="alert-destructive mb-3">
                                <OctagonAlert />
                                {(updateMutation.error as Error)?.message ||
                                    'Failed to save changes'}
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
                                    <span className="text-sm">Username</span>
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
                                    <span className="text-sm">Profile Picture URL</span>
                                    <input
                                        type="url"
                                        value={form.profile_picture ?? ''}
                                        onChange={(e) =>
                                            setForm((f) => ({
                                                ...f,
                                                profile_picture: e.target.value,
                                            }))
                                        }
                                        className="input"
                                        placeholder="https://…"
                                    />
                                </label>

                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">Role</span>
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
                                        <option value="user">User</option>
                                        <option value="admin">Admin</option>
                                    </select>
                                </label>

                                <label className="flex flex-col gap-1">
                                    <span className="text-sm">Max Content Rating</span>
                                    <select
                                        value={form.max_content_rating || ''}
                                        onChange={(e) =>
                                            setForm((f) => ({
                                                ...f,
                                                max_content_rating: e.target.value,
                                            }))
                                        }
                                        className="select w-full"
                                    >
                                        {ContentRatings.map((rating) => (
                                            <option key={rating} value={rating}>
                                                {rating}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            <div className="flex justify-end gap-3 mt-4">
                                <button
                                    type="button"
                                    className="btn-ghost"
                                    onClick={closeEditModal}
                                    disabled={isSaving}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="btn" disabled={isSaving}>
                                    {isSaving ? 'Saving…' : 'Save Changes'}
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
                            {(deleteMutation.error as Error)?.message || 'Failed to delete user'}
                        </div>
                    )}

                    <div className="flex flex-col gap-6">
                        <h2 className="text-lg font-semibold">Delete User</h2>
                        <p>
                            Are you sure you want to delete the user{' '}
                            <span className="font-semibold">{user.username}</span>? This action
                            cannot be undone!
                        </p>
                        <div className="flex justify-end gap-3">
                            <button
                                className="btn-ghost"
                                onClick={closeDeleteModal}
                                disabled={isDeleting}
                            >
                                Cancel
                            </button>
                            <button
                                className="btn-destructive"
                                onClick={() => deleteMutation.mutate()}
                                disabled={isDeleting}
                            >
                                {isDeleting ? 'Deleting…' : 'Delete'}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
};

const UserManagementSection = () => {
    const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

    const {
        data: users,
        isLoading: usersLoading,
        error: usersError,
    } = useApiQuery<SanitizedUserAttributes[]>(['users'], '/api/v1/users');

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                Manage Users
            </h2>

            {usersLoading && <LoadingDisplay />}

            {!usersLoading && (!users || usersError) && (
                <ErrorDisplay error={usersError || 'Unexpected error loading users'} />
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

            <button className="btn mt-3">
                <UserPlus className="w-4 h-4" />
                Add User
            </button>
        </section>
    );
};

export default UserManagementSection;
