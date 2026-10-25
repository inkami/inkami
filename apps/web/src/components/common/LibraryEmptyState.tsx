import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LibraryBig } from 'lucide-react';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/common/StateViews';

export function LibraryEmptyState() {
    const { t } = useTranslation(['main']);
    const { data: me } = useCurrentUser();
    const isAdmin = me?.role === 'admin';

    return (
        <EmptyState
            title={t('main:library_empty_title')}
            description={isAdmin ? t('main:library_empty_admin') : t('main:library_empty_user')}
            icon={<LibraryBig />}
        >
            {isAdmin && (
                <div className="flex flex-wrap justify-center gap-2">
                    <Button size="sm" render={<Link to="/dashboard/shelves" />}>
                        {t('main:manage_shelves')}
                    </Button>
                    <Button variant="outline" size="sm" render={<Link to="/dashboard/scans" />}>
                        {t('main:open_scans')}
                    </Button>
                </div>
            )}
        </EmptyState>
    );
}
