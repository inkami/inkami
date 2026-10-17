import { FC, useState } from 'react';
import { useApiQuery } from '../../../../hooks/rq';
import { LoadingDisplay } from '../../../common/LoadingDisplay';
import { Eye, EyeOff, OctagonAlert, RefreshCcw } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Modal from '../../../common/Modal';

const OpdsPasswordDisplay: FC<{ className?: string }> = ({ className }) => {
    const { t } = useTranslation(['dashboard']);
    const queryClient = useQueryClient();

    const {
        data: opsPasswordResponse,
        isLoading,
        isError,
    } = useApiQuery<{ opds_password: string }>(
        ['user_opds_password'],
        '/api/v1/users/me/opds-password'
    );

    const [revealed, setRevealed] = useState(false);
    const [resetOpdsModalOpen, setResetOpdsModalOpen] = useState(false);

    const resetOpsPassword = useMutation({
        mutationKey: ['reset_opds_password'],
        mutationFn: async () => {
            const response = await fetch('/api/v1/users/me/opds-password/reset', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
            });

            if (!response.ok) {
                throw new Error('Failed to reset OPDS password');
            }

            return response.json() as Promise<{ opds_password: string }>;
        },
        onSuccess: (data) => {
            queryClient.setQueryData(['user_opds_password'], data);
            setRevealed(true);
            setResetOpdsModalOpen(false);
        },
    });

    return (
        <div className={`card settings-card-bg p-4 gap-1 ${className}`}>
            <h3 className="font-semibold text-lg">{t('opds_password')}</h3>
            <p className="text-muted-foreground">
                <Trans
                    i18nKey="dashboard:opds_password_description"
                    components={{
                        linka: (
                            <a
                                href="https://inkami.org/docs/opds"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary underline"
                            />
                        ),
                    }}
                />
            </p>

            {isLoading ? (
                <LoadingDisplay />
            ) : isError ? (
                <div className="alert-destructive mt-2">
                    <OctagonAlert />
                    {t('dashboard:failed_to_load_opds_password')}
                </div>
            ) : (
                <div className="flex flex-row gap-3 mt-2">
                    <input
                        type={revealed ? 'text' : 'password'}
                        readOnly
                        value={opsPasswordResponse?.opds_password || ''}
                        className="input font-mono"
                        onFocus={(e) => e.currentTarget.select()}
                    />
                    <button className="btn-icon-ghost" onClick={() => setRevealed(!revealed)}>
                        {revealed ? <Eye /> : <EyeOff />}
                    </button>
                    <button
                        className={`btn-icon-ghost -ml-3`}
                        onClick={() => setResetOpdsModalOpen(true)}
                    >
                        <RefreshCcw />
                    </button>
                </div>
            )}
            <Modal isOpen={resetOpdsModalOpen} onClose={() => setResetOpdsModalOpen(false)}>
                <div>
                    <h2 className="text-xl font-semibold mb-4">
                        {t('dashboard:reset_opds_password')}
                    </h2>
                    <p className="mb-4">{t('dashboard:reset_opds_password_confirmation')}</p>
                    <div className="flex justify-end gap-2">
                        <button
                            className="btn-secondary"
                            onClick={() => setResetOpdsModalOpen(false)}
                        >
                            {t('common:cancel')}
                        </button>
                        <button
                            className={`btn-destructive ${resetOpsPassword.isPending ? 'loading' : ''}`}
                            onClick={() => resetOpsPassword.mutate()}
                            disabled={resetOpsPassword.isPending}
                        >
                            {t('dashboard:reset_opds_password')}
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default OpdsPasswordDisplay;
