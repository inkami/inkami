import { Languages, SunMoon } from 'lucide-react';
import { FC } from 'react';
import { useTheme } from '../../../../hooks/useTheme';
import LanguageSelector from '../../../common/LanguageSelector';
import { useTranslation } from 'react-i18next';

const PreferencesDisplay: FC<{ className?: string }> = ({ className }) => {
    const { t } = useTranslation(['dashboard']);
    const { theme, setTheme } = useTheme();

    return (
        <div className={`card settings-card-bg p-4 gap-1 ${className}`}>
            <h3 className="font-semibold text-lg">{t('dashboard:language_and_theme')}</h3>
            <p className="text-muted-foreground">{t('dashboard:language_and_theme_description')}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <label className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                        <Languages className="h-4 w-4" />
                        {t('dashboard:language')}
                    </div>
                    <LanguageSelector />
                </label>

                <label className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                        <SunMoon className="h-4 w-4" />
                        {t('dashboard:theme')}
                    </div>
                    <select
                        className="select w-full"
                        value={theme}
                        onChange={(e) =>
                            setTheme(e.currentTarget.value as 'light' | 'dark' | 'system')
                        }
                    >
                        <option value="system">{t('dashboard:theme_system')}</option>
                        <option value="light">{t('dashboard:theme_light')}</option>
                        <option value="dark">{t('dashboard:theme_dark')}</option>
                    </select>
                </label>
            </div>
        </div>
    );
};

export default PreferencesDisplay;
