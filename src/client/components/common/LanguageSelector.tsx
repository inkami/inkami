import { FC } from 'react';
import { useTranslation } from 'react-i18next';

const LanguageSelector: FC<{ className?: string }> = ({ className }) => {
    const { i18n } = useTranslation(['common']);

    const languages = [
        { code: 'en', name: 'English' },
        { code: 'de', name: 'Deutsch' },
        { code: 'ja', name: '日本語' },
    ].sort((a, b) => a.name.localeCompare(b.name));

    return (
        <select
            className={`select w-full ${className}`}
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
        >
            {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                    {lang.name}
                </option>
            ))}
        </select>
    );
};

export default LanguageSelector;
