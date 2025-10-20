import { FC, useState } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SanitizedUserAttributes } from '../../../../../common/interfaces/UserAttributes';
import ProfilePicture from '../../../common/ProfilePicture';
import { IdCard, Pen, ShieldUser, User } from 'lucide-react';
import { ErrorDisplay } from '../../../common/ErrorDisplay';
import Modal from '../../../common/Modal';
import FileInput from '../../../common/FileInput';

async function uploadProfilePictureFile(
    id: string | number,
    file: File
): Promise<{ url: string } | SanitizedUserAttributes | null> {
    const form = new FormData();
    form.append('profile_picture', file);

    const res = await fetch(`/api/v1/users/${id}/profile-picture`, {
        method: 'POST',
        body: form,
    });

    if (!res.ok) {
        const errorJson = await res.json().catch(() => '');
        throw new Error(errorJson?.error || `Failed to upload profile picture for user ${id}`);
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

    const [editPPModalOpen, setEditPPModalOpen] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [newProfilePictureError, setNewProfilePictureError] = useState<string | null>(null);

    const openEditPPModal = () => setEditPPModalOpen(true);
    const closeEditPPModal = () => {
        setEditPPModalOpen(false);
        setSelectedFile(null);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
        setNewProfilePictureError(null);
    };

    const uploadMutation = useMutation({
        mutationFn: ({ id, file }: { id: string | number; file: File }) =>
            uploadProfilePictureFile(id, file),
        onError: (error: Error) => {
            setNewProfilePictureError(error.message);
            console.error(error);
        },
        onSuccess: () => {
            closeEditPPModal();
        },
    });

    function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setNewProfilePictureError(
                t('dashboard:only_images_allowed') || 'Please choose an image file.'
            );
            return;
        }
        setNewProfilePictureError(null);
        setSelectedFile(file);
        const url = URL.createObjectURL(file);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(url);
    }

    return (
        <>
            <div className="card settings-card-bg flex-row items-center py-3 px-4 gap-4">
                <button className="relative group cursor-pointer" onClick={openEditPPModal}>
                    <ProfilePicture
                        profile_picture={`/api/v1/users/${user.id}/profile-picture?ts=${new Date().getTime()}`}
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
                    <div className="flex flex-row gap-2 sm:gap-4">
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
                    <FileInput onImageUpload={onFileChange} />

                    {previewUrl && (
                        <div className="flex flex-col gap-2 w-full">
                            <span className="text-sm opacity-80">{t('dashboard:preview')}</span>
                            <img
                                src={previewUrl}
                                alt="preview"
                                className="rounded-md border max-h-48 object-contain"
                            />
                        </div>
                    )}

                    <div className="flex gap-2 justify-end">
                        <button
                            className="btn-secondary"
                            onClick={closeEditPPModal}
                            disabled={uploadMutation.isPending}
                        >
                            {t('common:cancel')}
                        </button>
                        <button
                            className="btn btn-primary"
                            disabled={!selectedFile || uploadMutation.isPending}
                            onClick={() => {
                                if (!selectedFile) return;
                                setNewProfilePictureError(null);
                                uploadMutation.mutate({ id: user.id, file: selectedFile });
                            }}
                        >
                            {uploadMutation.isPending
                                ? t('common:uploading') || 'Uploading…'
                                : t('common:save')}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
};

export default UserAboutDisplay;
