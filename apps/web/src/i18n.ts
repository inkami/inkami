import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import Backend from 'i18next-http-backend';
import LanguageDetector from 'i18next-browser-languagedetector';
import { VERSION } from '@inkami/shared/version';

if (!i18next.isInitialized) {
    void i18next
        .use(Backend)
        .use(LanguageDetector)
        .use(initReactI18next)
        .init({
            fallbackLng: 'en',
            supportedLngs: ['en', 'de', 'ja'],
            ns: ['common', 'main', 'series', 'dashboard', 'reader', 'misc', 'search', 'setup'],
            defaultNS: 'common',
            backend: { loadPath: `/locales/{{lng}}/{{ns}}.json?v=${VERSION}` },
            interpolation: { escapeValue: false },
            react: { useSuspense: true },
        });
}

export default i18next;
