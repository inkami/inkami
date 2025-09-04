import { FC, useState } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SanitizedUserAttributes } from '../../../../../common/interfaces/UserAttributes';
import ProfilePicture from '../../../common/ProfilePicture';
import { IdCard, Pen, ShieldUser, User } from 'lucide-react';
import { ErrorDisplay } from '../../../common/ErrorDisplay';
import Modal from '../../../common/Modal';

async function updateProfilePicture(
    id: string | number,
    profile_picture?: string | null
): Promise<SanitizedUserAttributes | null> {
    const res = await fetch(`/api/v1/users/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile_picture }),
    });

    if (!res.ok) {
        const errorJson = await res.json().catch(() => '');
        throw new Error(errorJson.error || `Failed to update user ${id}`);
    }

    if (res.status === 204) return null;

    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
        return res.json();
    }

    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

const UserAboutDisplay: FC<{ user: CurrentUser }> = ({ user }) => {
    const { t } = useTranslation(['common', 'dashboard']);
    const queryClient = useQueryClient();

    const [editPPModalOpen, setEditPPModalOpen] = useState(false);
    const [newProfilePicture, setNewProfilePicture] = useState<string | null>(null);
    const [newProfilePictureError, setNewProfilePictureError] = useState<string | null>(null);

    const openEditPPModal = () => setEditPPModalOpen(true);
    const closeEditPPModal = () => setEditPPModalOpen(false);

    const updatePPMutation = useMutation({
        mutationFn: ({
            id,
            profile_picture,
        }: {
            id: string | number;
            profile_picture?: string | null;
        }) => updateProfilePicture(id, profile_picture),
        onError: (error: Error) => {
            setNewProfilePictureError(error.message);
            console.error(error);
            setNewProfilePicture(null);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['me'] });
            queryClient.invalidateQueries({ queryKey: ['users'] });
            closeEditPPModal();
        },
    });

    return (
        <>
            <div className="card bg-secondary/70 flex-row items-center py-3 px-4 gap-4">
                <button className="relative group cursor-pointer" onClick={openEditPPModal}>
                    <ProfilePicture
                        profile_picture={user.profile_picture}
                        username={user.username}
                        height={12}
                        className="h-12 w-12"
                    />
                    <div className="absolute -top-2 -right-2 bg-secondary rounded-full transition-opacity p-2 opacity-0 group-hover:opacity-100">
                        <Pen className="h-3 w-3" />
                    </div>
                </button>
                <div className="grid gap-0">
                    <span className="text-xl font-semibold">{user.username}</span>
                    <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
                        <div className="flex items-center gap-1" title={t('common:id')}>
                            <IdCard className="h-5 w-5" />
                            <span>{user.id}</span>
                        </div>
                        <div className="flex items-center gap-1" title={t('common:role')}>
                            {user.role === 'admin' && <ShieldUser className="h-5 w-5" />}
                            {user.role === 'user' && <User className="h-5 w-5" />}
                            <span>{t('common:role_' + user.role)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <Modal isOpen={editPPModalOpen} onClose={closeEditPPModal}>
                <h3>{t('dashboard:edit_profile_picture')}</h3>

                {newProfilePictureError && <ErrorDisplay error={newProfilePictureError} />}

                <div className="flex flex-col gap-4">
                    <label className="flex flex-col gap-1">
                        {t('dashboard:new_profile_picture')}
                        <input
                            type="text"
                            className="input input-bordered w-full"
                            value={newProfilePicture || ''}
                            onChange={(e) =>
                                setNewProfilePicture(
                                    e.target.value.trim() === '' ? null : e.target.value.trim()
                                )
                            }
                            placeholder={t('dashboard:profile_picture_placeholder') || undefined}
                        />
                    </label>
                    <div className="flex gap-2 justify-end">
                        <button className="btn-secondary" onClick={closeEditPPModal}>
                            {t('common:cancel')}
                        </button>
                        <button
                            className="btn btn-primary"
                            onClick={() => {
                                setNewProfilePictureError(null);
                                updatePPMutation.mutate({
                                    id: user.id,
                                    profile_picture: newProfilePicture,
                                });
                            }}
                        >
                            {t('common:save')}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
};

export default UserAboutDisplay;
