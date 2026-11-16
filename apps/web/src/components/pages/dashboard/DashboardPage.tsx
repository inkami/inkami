import { Navigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
    ChartColumn,
    House,
    Library,
    Radar,
    Server,
    Settings,
    ShieldAlert,
    Users,
    Webhook,
} from 'lucide-react';
import { VERSION } from '@inkami/shared/version';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { SidebarNav, SidebarNavItem } from '@/components/pages/settings/SettingsCard';
import { ServerSettingsSection } from './ServerSettingsSection';
import { ShelvesSection } from './ShelvesSection';
import { HomeSection } from './HomeSection';
import { ScansSection } from './ScansSection';
import { UsersSection } from './UsersSection';
import { WebhooksSection } from './WebhooksSection';
import { StatsSection } from './StatsSection';

const SECTIONS = {
    settings: {
        icon: <Settings />,
        label: 'dashboard:section_settings',
        element: <ServerSettingsSection />,
    },
    users: { icon: <Users />, label: 'dashboard:section_users', element: <UsersSection /> },
    shelves: { icon: <Library />, label: 'dashboard:section_shelves', element: <ShelvesSection /> },
    scans: { icon: <Radar />, label: 'dashboard:section_scans', element: <ScansSection /> },
    home: { icon: <House />, label: 'dashboard:section_home', element: <HomeSection /> },
    stats: { icon: <ChartColumn />, label: 'dashboard:section_stats', element: <StatsSection /> },
    webhooks: {
        icon: <Webhook />,
        label: 'dashboard:section_webhooks',
        element: <WebhooksSection />,
    },
} as const;
type SectionId = keyof typeof SECTIONS;

const isSection = (value: string | undefined): value is SectionId =>
    value !== undefined && value in SECTIONS;

export default function DashboardPage() {
    const { t } = useTranslation(['dashboard', 'common']);
    const { section } = useParams<{ section: string }>();
    const { data: user, isLoading, error } = useCurrentUser();
    useDocumentTitle(t('dashboard:title'));

    if (!isSection(section)) return <Navigate to="/dashboard/settings" replace />;
    if (isLoading) return <LoadingState />;
    if (error || !user)
        return <ErrorState error={error ?? t('dashboard:failed_to_load_user_data')} />;
    if (user.role !== 'admin')
        return (
            <div className="py-16">
                <EmptyState
                    icon={<ShieldAlert />}
                    title={t('dashboard:admin_only')}
                    description={t('dashboard:admin_only_description')}
                />
            </div>
        );

    return (
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:gap-10">
            <aside className="flex flex-col gap-4 md:sticky md:top-24 md:w-60 md:shrink-0">
                <div className="flex items-center gap-3 px-1">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary [&_svg]:size-5 [&_svg]:text-muted-foreground">
                        <Server />
                    </div>
                    <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate font-semibold">{t('dashboard:title')}</span>
                        <span className="text-muted-foreground text-xs">Inkami v{VERSION}</span>
                    </div>
                </div>

                <SidebarNav>
                    {(Object.keys(SECTIONS) as SectionId[]).map((id) => (
                        <SidebarNavItem key={id} to={`/dashboard/${id}`} icon={SECTIONS[id].icon}>
                            {t(SECTIONS[id].label)}
                        </SidebarNavItem>
                    ))}
                </SidebarNav>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col gap-6">{SECTIONS[section].element}</div>
        </div>
    );
}
