import { FC } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';

const PasswordResetDisplay: FC<{ user: CurrentUser }> = ({ user }) => {
    return (
        <div className="card bg-secondary/70 p-4 gap-1">
            <h3 className="font-semibold text-lg">Password Reset</h3>
            <p className="text-muted-foreground">
                If you have forgotten your password, you can reset it here.
            </p>
        </div>
    );
};

export default PasswordResetDisplay;
