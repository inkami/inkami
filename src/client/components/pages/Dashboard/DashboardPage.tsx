import {
    Activity,
    ChartLine,
    KeyRound,
    LogOut,
    MonitorSmartphone,
    Radar,
    Server,
    Settings,
    User,
    Users,
} from 'lucide-react';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import Header from '../../layout/Header';
import { ReactNode, useState } from 'react';
import UserManagementSection from './UserManagementSection';
import ActivitySection from './ActivitySection';
import ProfilePicture from '../../common/ProfilePicture';
import ScanManagementSection from './ScanManagementSection';
import SessionsSection from './SessionsSection';

type Tab =
    | 'user_general'
    | 'user_api_keys'
    | 'user_sessions'
    | 'server_settings'
    | 'server_users'
    | 'server_activity'
    | 'server_scans'
    | 'server_stats';

interface TabEntry {
    id: Tab;
    label: ReactNode;
}

const DashboardPage = () => {
    const [selectedTab, setSelectedTab] = useState<Tab>('user_general');
    const { data: user, isLoading, isError } = useCurrentUser();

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
                <ErrorDisplay error="Failed to load user data." />
            </>
        );
    }

    const userTabs: TabEntry[] = [
        {
            id: 'user_general',
            label: (
                <>
                    <User />
                    General
                </>
            ),
        },
        {
            id: 'user_api_keys',
            label: (
                <>
                    <KeyRound />
                    API Keys
                </>
            ),
        },
        {
            id: 'user_sessions',
            label: (
                <>
                    <MonitorSmartphone />
                    Sessions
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
                    Settings
                </>
            ),
        },
        {
            id: 'server_users',
            label: (
                <>
                    <Users />
                    Users
                </>
            ),
        },
        {
            id: 'server_scans',
            label: (
                <>
                    <Radar />
                    Scans
                </>
            ),
        },
        {
            id: 'server_activity',
            label: (
                <>
                    <Activity />
                    Activity
                </>
            ),
        },
        {
            id: 'server_stats',
            label: (
                <>
                    <ChartLine />
                    Statistics
                </>
            ),
        },
    ];

    return (
        <>
            <Header />
            <div className="flex flex-col md:flex-row gap-12 mb-6">
                <nav className="flex flex-col gap-3 w-full md:w-min md:min-w-50">
                    <div className="flex items-center gap-3 pb-3 border-b-2 divider-color">
                        <ProfilePicture
                            profile_picture={user.profile_picture}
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
                        <a href="/logout" className="btn-ghost text-destructive justify-start">
                            <LogOut />
                            Logout
                        </a>
                    </div>

                    {user.role === 'admin' && (
                        <>
                            <div className="flex items-center gap-3 mt-6 pb-3 border-b-2 divider-color">
                                <Server className="h-5 w-5" />
                                Server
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
                </nav>
                <main className="grow">
                    {selectedTab === 'user_general' && (
                        <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                            General
                        </h2>
                    )}
                    {selectedTab === 'user_api_keys' && (
                        <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                            API Keys
                        </h2>
                    )}
                    {selectedTab === 'user_sessions' && <SessionsSection />}
                    {selectedTab === 'server_settings' && user.role === 'admin' && (
                        <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                            Settings
                        </h2>
                    )}
                    {selectedTab === 'server_users' && user.role === 'admin' && (
                        <UserManagementSection />
                    )}
                    {selectedTab === 'server_activity' && user.role === 'admin' && (
                        <ActivitySection />
                    )}
                    {selectedTab === 'server_scans' && user.role === 'admin' && (
                        <ScanManagementSection />
                    )}
                    {selectedTab === 'server_stats' && user.role === 'admin' && (
                        <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                            Statistics
                        </h2>
                    )}
                </main>
            </div>
        </>
    );
};

export default DashboardPage;
