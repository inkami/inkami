import { FC, useState } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck, OctagonAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

async function changePassword(
    userId: string | number,
    currentPassword: string,
    newPassword: string
) {
    const res = await fetch(`/api/v1/users/${userId}/password`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            old_password: currentPassword,
            new_password: newPassword,
        }),
    });

    if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to change password');
    }

    return res;
}

const PasswordResetDisplay: FC<{ user: CurrentUser; className?: string }> = ({
    user,
    className,
}) => {
    const { t } = useTranslation(['dashboard']);

    const [currentPassword, setCurrentPassword] = useState<string>('');
    const [newPassword, setNewPassword] = useState<string>('');
    const [confirmPassword, setConfirmPassword] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const changePasswordMutation = useMutation({
        mutationFn: () => {
            setSuccessMessage(null);
            return changePassword(user.id, currentPassword, newPassword);
        },
        onSuccess: () => {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setError(null);
            setSuccessMessage(t('dashboard:pwd_changed_success'));
        },
        onError: (err: any) => {
            setError(err.message);
        },
    });

    const handleSubmit = () => {
        if (!currentPassword || !newPassword || !confirmPassword) {
            setError(t('dashboard:all_fields_required'));
            return;
        }

        if (newPassword !== confirmPassword) {
            setError(t('dashboard:new_passwords_no_match'));
            return;
        }

        changePasswordMutation.mutate();
    };

    return (
        <div className={`card settings-card-bg p-4 gap-1 ${className}`}>
            <h3 className="font-semibold text-lg">{t('dashboard:password_reset')}</h3>
            <p className="text-muted-foreground">{t('dashboard:password_reset_description')}</p>

            {successMessage && (
                <div className="alert mt-2">
                    <CircleCheck />
                    {successMessage}
                </div>
            )}

            {error && (
                <div className="alert-destructive mt-2">
                    <OctagonAlert />
                    {error}
                </div>
            )}

            <div className="flex flex-col gap-3 mt-2">
                <label className="label grid gap-2">
                    <span className="label-text">{t('dashboard:current_password')}</span>
                    <input
                        type="password"
                        className="input w-full"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                </label>

                <label className="label grid gap-2">
                    <span className="label-text">{t('dashboard:new_password')}</span>
                    <input
                        type="password"
                        className="input w-full"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                    />
                </label>

                <label className="label grid gap-2">
                    <span className="label-text">{t('dashboard:confirm_new_password')}</span>
                    <input
                        type="password"
                        className="input w-full"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                </label>
            </div>

            <button className="btn btn-primary mt-3 self-end" onClick={handleSubmit}>
                {t('dashboard:change_password')}
            </button>
        </div>
    );
};

export default PasswordResetDisplay;
