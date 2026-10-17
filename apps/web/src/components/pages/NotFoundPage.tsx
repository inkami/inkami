import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { FileQuestion, House } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/common/StateViews';

export default function NotFoundPage() {
    const { t } = useTranslation(['misc', 'common']);
    useDocumentTitle(t('misc:404_title'));

    return (
        <div className="py-16">
            <EmptyState
                title={t('misc:404_title')}
                description={t('misc:404_subtitle')}
                icon={<FileQuestion />}
            >
                <Button variant="outline" render={<Link to="/" />}>
                    <House />
                    {t('common:home')}
                </Button>
            </EmptyState>
        </div>
    );
}
