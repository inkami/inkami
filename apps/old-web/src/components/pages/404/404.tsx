import { useTranslation } from 'react-i18next';
import Header from '../../layout/Header';
import Page from '../Page';

const NotFoundPage = () => {
    const { t } = useTranslation(['misc']);

    return (
        <Page title={t('404_title')}>
            <Header />
            <main className="flex flex-col items-center justify-center gap-3 mt-20">
                <h1 className="text-3xl font-bold">{t('404_title')}</h1>
                <p className="text-lg text-muted-foreground">{t('404_subtitle')}</p>
            </main>
        </Page>
    );
};

export default NotFoundPage;
