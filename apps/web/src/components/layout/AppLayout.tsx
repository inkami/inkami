import { Link, NavLink, Outlet } from 'react-router';
import { House, Languages, LogOut, Search, SunMoon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useTheme } from '@/components/theme-provider';
import { logout } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    Menu,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuPopup,
    MenuRadioGroup,
    MenuRadioItem,
    MenuSeparator,
    MenuSub,
    MenuSubPopup,
    MenuSubTrigger,
    MenuTrigger,
} from '@/components/ui/menu';

const LANGUAGES = [
    { code: 'en', label: 'English' },
    { code: 'de', label: 'Deutsch' },
    { code: 'ja', label: '日本語' },
];

function NavButton({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
    return (
        <Button
            variant="ghost"
            render={
                <NavLink
                    to={to}
                    end
                    className={({ isActive }) => cn(isActive && 'bg-accent')}
                    aria-label={label}
                />
            }
        >
            {icon}
            <span className="hidden sm:inline">{label}</span>
        </Button>
    );
}

function UserMenu() {
    const { t, i18n } = useTranslation(['dashboard']);
    const { data: user } = useCurrentUser();
    const { theme, setTheme } = useTheme();

    if (!user) return null;

    return (
        <Menu>
            <MenuTrigger
                render={
                    <Button variant="ghost" className="gap-2 ps-2" aria-label={user.username} />
                }
            >
                <Avatar className="size-6">
                    <AvatarImage src={`/api/v1/users/${user.id}/profile-picture`} alt="" />
                    <AvatarFallback className="text-xs">
                        {user.username.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline">{user.username}</span>
            </MenuTrigger>
            <MenuPopup align="end" className="min-w-48">
                <MenuGroup>
                    <MenuGroupLabel>{user.username}</MenuGroupLabel>
                </MenuGroup>
                <MenuSub>
                    <MenuSubTrigger>
                        <SunMoon />
                        {t('dashboard:theme')}
                    </MenuSubTrigger>
                    <MenuSubPopup>
                        <MenuRadioGroup
                            value={theme}
                            onValueChange={(v) => setTheme(v as typeof theme)}
                        >
                            <MenuRadioItem value="light">
                                {t('dashboard:theme_light')}
                            </MenuRadioItem>
                            <MenuRadioItem value="dark">{t('dashboard:theme_dark')}</MenuRadioItem>
                            <MenuRadioItem value="system">
                                {t('dashboard:theme_system')}
                            </MenuRadioItem>
                        </MenuRadioGroup>
                    </MenuSubPopup>
                </MenuSub>
                <MenuSub>
                    <MenuSubTrigger>
                        <Languages />
                        {t('dashboard:language')}
                    </MenuSubTrigger>
                    <MenuSubPopup>
                        <MenuRadioGroup
                            value={i18n.resolvedLanguage}
                            onValueChange={(v) => void i18n.changeLanguage(v as string)}
                        >
                            {LANGUAGES.map((l) => (
                                <MenuRadioItem key={l.code} value={l.code}>
                                    {l.label}
                                </MenuRadioItem>
                            ))}
                        </MenuRadioGroup>
                    </MenuSubPopup>
                </MenuSub>
                <MenuSeparator />
                <MenuItem variant="destructive" onClick={() => void logout()}>
                    <LogOut />
                    {t('dashboard:logout')}
                </MenuItem>
            </MenuPopup>
        </Menu>
    );
}

export function Header() {
    const { t } = useTranslation(['common']);
    const { data: user } = useCurrentUser();

    return (
        <header className="sticky top-0 z-40 border-b bg-background/72 pt-[env(safe-area-inset-top)] backdrop-blur-xl supports-[backdrop-filter]:bg-background/56">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
                <Link
                    to="/"
                    className="flex items-center gap-2 rounded-lg font-semibold text-lg tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <img src="/api/v1/logo" alt="" className="size-8" />
                    Inkami
                </Link>
                {user && (
                    <nav className="flex items-center gap-1">
                        <NavButton to="/" icon={<House />} label={t('common:home')} />
                        <NavButton to="/search" icon={<Search />} label={t('common:search')} />
                        <UserMenu />
                    </nav>
                )}
            </div>
        </header>
    );
}

/** Page chrome for everything except the reader: sticky header and a centered content column. */
export function AppLayout() {
    return (
        <div className="flex min-h-dvh flex-col overflow-x-clip">
            <Header />
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] md:py-8">
                <Outlet />
            </main>
        </div>
    );
}
