import {
    Activity,
    BookOpen,
    ChartLine,
    KeyRound,
    Library,
    LogOut,
    MonitorSmartphone,
    Palette,
    Radar,
    Server,
    Settings,
    User,
    Users,
    Webhook,
} from 'lucide-react';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import Header from '../../layout/Header';
import { ReactNode, useEffect, useState } from 'react';
import UserManagementSection from './UserManagementSection';
import ActivitySection from './ActivitySection';
import ProfilePicture from '../../common/ProfilePicture';
import ScanManagementSection from './ScanManagementSection';
import SessionsSection from './SessionsSection';
import StatsSection from './StatsSection';
import { useTranslation } from 'react-i18next';
import ServerSettingsSection from './ServerSettings';
import ApiKeysSection from './ApiKeysSection';
import UserSection from './UserSection/UserSection';
import { clearAuth } from '../../../auth/refresh';
import { VERSION } from '../../../../common/version';
import ReaderSection from './ReaderSection';
import Page from '../Page';
import { useNavigate } from 'react-router';
import WebhooksSection from './WebhooksSection';
import BrandingSection from './BrandingSection';
import ShelvesSection from './ShelvesSection';

type Tab =
    | 'user_general'
    | 'user_reader_settings'
    | 'user_api_keys'
    | 'user_sessions'
    | 'server_settings'
    | 'server_users'
    | 'server_activity'
    | 'server_webhooks'
    | 'server_scans'
    | 'server_shelves'
    | 'server_stats'
    | 'server_branding';

interface TabEntry {
    id: Tab;
    label: ReactNode;
}

function isTab(value: string): value is Tab {
    return [
        'user_general',
        'user_reader_settings',
        'user_api_keys',
        'user_sessions',
        'server_settings',
        'server_users',
        'server_activity',
        'server_webhooks',
        'server_scans',
        'server_shelves',
        'server_stats',
        'server_branding',
    ].includes(value);
}

async function logout() {
    try {
        await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
        clearAuth();
        // full reload so no cached user data survives the logout
        window.location.assign('/login');
    }
}

const DashboardPage = () => {
    const navigate = useNavigate();

    const section = new URLSearchParams(window.location.search).get('section') || '';
    const [initialSection] = useState<string>(isTab(section) ? section : 'user_general');

    const { t } = useTranslation(['dashboard']);
    const [selectedTab, setSelectedTab] = useState<Tab>((initialSection as Tab) || 'user_general');
    const { data: user, isLoading, isError } = useCurrentUser();

    useEffect(() => {
        if (selectedTab) {
            navigate(`?section=${encodeURIComponent(selectedTab)}`, { replace: true });
        } else {
            navigate('', { replace: true });
        }
    }, [selectedTab, navigate]);

    if (isLoading) {
        return (
            <>
                <Header />
                <LoadingDisplay />
            </>
        );
    }

    if (!user || isError) {
        return (
            <>
                <Header />
                <ErrorDisplay error={t('failed_to_load_user_data')} />
            </>
        );
    }

    const userTabs: TabEntry[] = [
        {
            id: 'user_general',
            label: (
                <>
                    <User />
                    {t('dashboard:section_general')}
                </>
            ),
        },
        {
            id: 'user_reader_settings',
            label: (
                <>
                    <BookOpen />
                    {t('dashboard:section_reader_settings')}
                </>
            ),
        },
        {
            id: 'user_api_keys',
            label: (
                <>
                    <KeyRound />
                    {t('dashboard:section_api_keys')}
                </>
            ),
        },
        {
            id: 'user_sessions',
            label: (
                <>
                    <MonitorSmartphone />
                    {t('dashboard:section_sessions')}
                </>
            ),
        },
    ];

    const serverTabs: TabEntry[] = [
        {
            id: 'server_settings',
            label: (
                <>
                    <Settings />
                    {t('dashboard:section_settings')}
                </>
            ),
        },
        {
            id: 'server_shelves',
            label: (
                <>
                    <Library />
                    {t('dashboard:section_shelves')}
                </>
            ),
        },
        {
            id: 'server_scans',
            label: (
                <>
                    <Radar />
                    {t('dashboard:section_scans')}
                </>
            ),
        },
        {
            id: 'server_users',
            label: (
                <>
                    <Users />
                    {t('dashboard:section_users')}
                </>
            ),
        },
        {
            id: 'server_activity',
            label: (
                <>
                    <Activity />
                    {t('dashboard:section_activity')}
                </>
            ),
        },
        {
            id: 'server_webhooks',
            label: (
                <>
                    <Webhook />
                    {t('dashboard:section_webhooks')}
                </>
            ),
        },
        {
            id: 'server_branding',
            label: (
                <>
                    <Palette />
                    {t('dashboard:section_branding')}
                </>
            ),
        },
        {
            id: 'server_stats',
            label: (
                <>
                    <ChartLine />
                    {t('dashboard:section_stats')}
                </>
            ),
        },
    ];

    return (
        <Page title={t('dashboard:title')}>
            <Header />
            <div className="flex flex-col md:flex-row gap-12 mb-6">
                <nav className="flex flex-col gap-3 w-full md:w-min md:min-w-50">
                    <div className="flex items-center gap-3 pb-3 border-b-2 divider-color">
                        <ProfilePicture
                            profile_picture={`/api/v1/users/${user.id}/profile-picture?ts=${new Date().getTime()}`}
                            username={user.username}
                            height={8}
                        />
                        {user.username || 'User'}
                    </div>
                    <div className="flex flex-col gap-2">
                        {userTabs.map((tab) => (
                            <button
                                key={tab.id}
                                className={
                                    (selectedTab === tab.id ? 'btn-secondary' : 'btn-ghost') +
                                    ' justify-start'
                                }
                                onClick={() => setSelectedTab(tab.id)}
                            >
                                {tab.label}
                            </button>
                        ))}
                        <button
                            type="button"
                            className="btn-ghost text-destructive justify-start"
                            onClick={logout}
                        >
                            <LogOut />
                            {t('dashboard:logout')}
                        </button>
                    </div>

                    {user.role === 'admin' && (
                        <>
                            <div className="flex items-center gap-3 mt-6 pb-3 border-b-2 divider-color">
                                <Server className="h-5 w-5" />
                                {t('dashboard:server')}
                            </div>
                            {serverTabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    className={
                                        (selectedTab === tab.id ? 'btn-secondary' : 'btn-ghost') +
                                        ' justify-start'
                                    }
                                    onClick={() => setSelectedTab(tab.id)}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </>
                    )}

                    <span className="mt-0 ml-3 text-xs text-muted-foreground">
                        Inkami v{VERSION}
                    </span>
                </nav>
                <main className="grow min-w-0">
                    {selectedTab === 'user_general' && <UserSection user={user} />}
                    {selectedTab === 'user_reader_settings' && <ReaderSection />}
                    {selectedTab === 'user_api_keys' && <ApiKeysSection />}
                    {selectedTab === 'user_sessions' && <SessionsSection />}
                    {selectedTab === 'server_settings' && user.role === 'admin' && (
                        <ServerSettingsSection />
                    )}
                    {selectedTab === 'server_users' && user.role === 'admin' && (
                        <UserManagementSection />
                    )}
                    {selectedTab === 'server_activity' && user.role === 'admin' && (
                        <ActivitySection />
                    )}
                    {selectedTab === 'server_webhooks' && user.role === 'admin' && (
                        <WebhooksSection />
                    )}
                    {selectedTab === 'server_shelves' && user.role === 'admin' && (
                        <ShelvesSection />
                    )}
                    {selectedTab === 'server_scans' && user.role === 'admin' && (
                        <ScanManagementSection />
                    )}
                    {selectedTab === 'server_stats' && user.role === 'admin' && <StatsSection />}
                    {selectedTab === 'server_branding' && user.role === 'admin' && (
                        <BrandingSection />
                    )}
                </main>
            </div>
        </Page>
    );
};

export default DashboardPage;
