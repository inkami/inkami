import { FC, useState } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck, OctagonAlert } from 'lucide-react';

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

const PasswordResetDisplay: FC<{ user: CurrentUser }> = ({ user }) => {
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
            setSuccessMessage('Password changed successfully.');
        },
        onError: (err: any) => {
            setError(err.message);
        },
    });

    const handleSubmit = () => {
        if (!currentPassword || !newPassword || !confirmPassword) {
            setError('All fields are required.');
            return;
        }

        if (newPassword !== confirmPassword) {
            setError('New passwords do not match.');
            return;
        }

        changePasswordMutation.mutate();
    };

    return (
        <div className="card bg-secondary/70 p-4 gap-1">
            <h3 className="font-semibold text-lg">Password Reset</h3>
            {/* <p className="text-muted-foreground">
                If you have forgotten your password, you can reset it here.
            </p> */}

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
                    <span className="label-text">Current Password</span>
                    <input
                        type="password"
                        className="input w-full"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                </label>

                <label className="label grid gap-2">
                    <span className="label-text">New Password</span>
                    <input
                        type="password"
                        className="input w-full"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                    />
                </label>

                <label className="label grid gap-2">
                    <span className="label-text">Confirm New Password</span>
                    <input
                        type="password"
                        className="input w-full"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                </label>
            </div>

            <button className="btn btn-primary mt-3 self-end" onClick={handleSubmit}>
                Change Password
            </button>
        </div>
    );
};

export default PasswordResetDisplay;
