import { FC, useState } from 'react';
import { useApiQuery } from '../../../../hooks/rq';
import { LoadingDisplay } from '../../../common/LoadingDisplay';
import { Eye, EyeOff, OctagonAlert } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';

const OpdsPasswordDisplay: FC<{ className?: string }> = ({ className }) => {
    const { t } = useTranslation(['dashboard']);

    const {
        data: opsPasswordResponse,
        isLoading,
        isError,
    } = useApiQuery<{ opds_password: string }>(
        ['user_opds_password'],
        '/api/v1/users/me/opds-password'
    );

    const [revealed, setRevealed] = useState(false);

    return (
        <div className={`card bg-secondary/70 p-4 gap-1 ${className}`}>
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
                </div>
            )}
        </div>
    );
};

export default OpdsPasswordDisplay;
