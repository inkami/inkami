import type { ReactNode } from 'react';
import { Navigate, NavLink, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BookOpen, KeyRound, LogOut, MonitorSmartphone, User } from 'lucide-react';
import { VERSION } from '@inkami/shared/version';
import { logout } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useProfilePictureUrl } from '@/hooks/useProfilePicture';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { AccountSection } from './AccountSection';
import { ReaderSettingsSection } from './ReaderSettingsSection';
import { ApiKeysSection } from './ApiKeysSection';
import { SessionsSection } from './SessionsSection';

const SECTIONS = {
    account: { icon: <User />, label: 'dashboard:section_general', element: <AccountSection /> },
    reader: {
        icon: <BookOpen />,
        label: 'dashboard:section_reader_settings',
        element: <ReaderSettingsSection />,
    },
    'api-keys': {
        icon: <KeyRound />,
        label: 'dashboard:section_api_keys',
        element: <ApiKeysSection />,
    },
    sessions: {
        icon: <MonitorSmartphone />,
        label: 'dashboard:section_sessions',
        element: <SessionsSection />,
    },
} as const;
type SectionId = keyof typeof SECTIONS;

const isSection = (value: string | undefined): value is SectionId =>
    value !== undefined && value in SECTIONS;

function NavItem({ to, icon, children }: { to: string; icon: ReactNode; children: ReactNode }) {
    return (
        <NavLink
            to={to}
            replace
            className={({ isActive }) =>
                cn(
                    'flex h-10 shrink-0 items-center gap-2.5 rounded-full px-4 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0',
                    isActive
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )
            }
        >
            {icon}
            {children}
        </NavLink>
    );
}

export default function SettingsPage() {
    const { t } = useTranslation(['dashboard', 'common']);
    const { section } = useParams<{ section: string }>();
    const { data: user, isLoading, error } = useCurrentUser();
    const avatarUrl = useProfilePictureUrl(user?.id);
    useDocumentTitle(t('dashboard:settings'));

    if (!isSection(section)) return <Navigate to="/settings/account" replace />;
    if (isLoading) return <LoadingState />;
    if (error || !user)
        return <ErrorState error={error ?? t('dashboard:failed_to_load_user_data')} />;

    return (
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:gap-10">
            <aside className="flex flex-col gap-4 md:sticky md:top-24 md:w-60 md:shrink-0">
                <div className="flex items-center gap-3 px-1">
                    <Avatar className="size-10">
                        <AvatarImage src={avatarUrl} alt="" />
                        <AvatarFallback>{user.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate font-semibold">{user.username}</span>
                        <span className="text-muted-foreground text-xs">
                            {t(`common:role_${user.role}`)}
                        </span>
                    </div>
                </div>

                {/* A scrolling row of pills on small screens, a column beside the content on wide ones. */}
                <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-col md:overflow-visible md:rounded-3xl md:border md:bg-card/60 md:p-2">
                    {(Object.keys(SECTIONS) as SectionId[]).map((id) => (
                        <NavItem key={id} to={`/settings/${id}`} icon={SECTIONS[id].icon}>
                            {t(SECTIONS[id].label)}
                        </NavItem>
                    ))}
                    <button
                        type="button"
                        onClick={() => void logout()}
                        className="flex h-10 shrink-0 items-center gap-2.5 rounded-full px-4 font-medium text-destructive-foreground text-sm outline-none transition-colors hover:bg-destructive/8 focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4"
                    >
                        <LogOut />
                        {t('dashboard:logout')}
                    </button>
                </nav>

                <span className="px-1 text-muted-foreground text-xs max-md:hidden">
                    Inkami v{VERSION}
                </span>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col gap-6">{SECTIONS[section].element}</div>
        </div>
    );
}
