import { useState } from 'react';
import { useApiQuery } from '../../../../hooks/rq';
import { LoadingDisplay } from '../../../common/LoadingDisplay';
import { Eye, EyeOff, OctagonAlert } from 'lucide-react';

const OpdsPasswordDisplay = () => {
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
        <div className="card bg-secondary/70 p-4 gap-1">
            <h3 className="font-semibold text-lg">OPDS Password</h3>
            <p className="text-muted-foreground">
                This password can be used to authenticate OPDS requests. Read more{' '}
                <a className="text-primary hover:underline" href="#">
                    here
                </a>
                .
            </p>
            {isLoading ? (
                <LoadingDisplay />
            ) : isError ? (
                <div className="alert-destructive mt-2">
                    <OctagonAlert />
                    Failed to load OPDS password.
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
