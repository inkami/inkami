import { Construction } from 'lucide-react';
import { FC } from 'react';
import { useTranslation } from 'react-i18next';
import useDeveloperMode from '../../../../hooks/useDeveloperMode';

const DeveloperModeDisplay: FC = () => {
    const { t } = useTranslation(['dashboard']);

    const [isDevMode, toggleDevMode] = useDeveloperMode();

    return (
        <div className="card p-6 settings-card-bg flex flex-col gap-3">
            <div className="flex items-center gap-3">
                <Construction />
                <h3 className="text-lg font-semibold">{t('dashboard:developer_mode')}</h3>
            </div>
            <p className="text-muted-foreground">{t('dashboard:developer_mode_description')}</p>
            <div className="flex items-center gap-3">
                <input
                    type="checkbox"
                    role="switch"
                    id="developer-mode-switch"
                    className="input"
                    checked={isDevMode}
                    onChange={toggleDevMode}
                />
                <label htmlFor="developer-mode-switch" className="cursor-pointer">
                    {isDevMode
                        ? t('dashboard:developer_mode_on')
                        : t('dashboard:developer_mode_off')}
                </label>
            </div>
        </div>
    );
};

export default DeveloperModeDisplay;
