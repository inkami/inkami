import { useTranslation } from 'react-i18next';

const LanguageSelector = () => {
    const { i18n } = useTranslation(['common']);

    const languages = [
        { code: 'en', name: 'English' },
        { code: 'de', name: 'Deutsch' },
    ];

    return (
        <select
            className="select"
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
