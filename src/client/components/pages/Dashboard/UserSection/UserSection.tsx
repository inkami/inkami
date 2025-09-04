import { FC } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';
import UserAboutDisplay from './UserAboutDisplay';
import { useTranslation } from 'react-i18next';

const UserSection: FC<{ user: CurrentUser }> = ({ user }) => {
    const { t } = useTranslation(['dashboard']);

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_general')}
            </h2>

            <UserAboutDisplay user={user} />
        </section>
    );
};

export default UserSection;
