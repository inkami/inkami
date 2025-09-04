import { FC } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';
import UserAboutDisplay from './UserAboutDisplay';
import { useTranslation } from 'react-i18next';
import PasswordResetDisplay from './PasswordResetDisplay';
import OpdsPasswordDisplay from './OpdsPasswordDisplay';

const UserSection: FC<{ user: CurrentUser }> = ({ user }) => {
    const { t } = useTranslation(['dashboard']);

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_general')}
            </h2>

            <UserAboutDisplay user={user} />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                <PasswordResetDisplay user={user} />
                <OpdsPasswordDisplay />
            </div>
        </section>
    );
};

export default UserSection;
