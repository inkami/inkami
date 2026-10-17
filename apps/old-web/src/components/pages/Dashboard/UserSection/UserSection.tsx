import { FC } from 'react';
import { CurrentUser } from '../../../../hooks/useCurrentUser';
import UserAboutDisplay from './UserAboutDisplay';
import { useTranslation } from 'react-i18next';
import PasswordResetDisplay from './PasswordResetDisplay';
import OpdsPasswordDisplay from './OpdsPasswordDisplay';
import PreferencesDisplay from './PreferencesDisplay';
import TOTPSection from './TOTPSection';
import DeveloperModeDisplay from './DeveloperModeDisplay';

const UserSection: FC<{ user: CurrentUser }> = ({ user }) => {
    const { t } = useTranslation(['dashboard']);

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_general')}
            </h2>

            <UserAboutDisplay user={user} />

            <div className="grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-2 gap-3 mt-3">
                <PreferencesDisplay />
                <OpdsPasswordDisplay className="lg:col-start-1 lg:row-start-2" />
                <PasswordResetDisplay
                    user={user}
                    className="lg:row-span-2 lg:col-start-2 lg:row-start-1"
                />
                <TOTPSection />
                <DeveloperModeDisplay />
            </div>
        </section>
    );
};

export default UserSection;
