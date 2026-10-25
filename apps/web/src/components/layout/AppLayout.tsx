import { Link, NavLink, Outlet } from 'react-router';
import {
    House,
    Languages,
    Laptop,
    Library,
    LogOut,
    Moon,
    Search,
    Server,
    Settings,
    Sun,
    SunMoon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useProfilePictureUrl } from '@/hooks/useProfilePicture';
import { useTheme } from '@/components/theme-provider';
import { logout } from '@/lib/api';
import { useBranding } from '@/hooks/useBranding';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    Menu,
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
import type { FlagComponent } from 'country-flag-icons/react/3x2';
import { US, DE, JP } from 'country-flag-icons/react/3x2';

export interface SupportedLanguage {
    code: string;
    Flag: FlagComponent;
    label: string;
}

export const LANGUAGES: SupportedLanguage[] = [
    { code: 'en', label: 'English', Flag: US },
    { code: 'de', label: 'Deutsch', Flag: DE },
    { code: 'ja', label: '日本語', Flag: JP },
];

function NavButton({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
    return (
        <Button
            variant="ghost"
            className="rounded-full aria-[current=page]:bg-accent"
            render={<NavLink to={to} end aria-label={label} />}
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
    const avatarUrl = useProfilePictureUrl(user?.id);

    if (!user) return null;

    return (
        <Menu>
            <MenuTrigger
                render={
                    <Button
                        variant="ghost"
                        className="gap-2 rounded-full ps-1.5"
                        aria-label={user.username}
                    />
                }
            >
                <Avatar className="size-6">
                    <AvatarImage src={avatarUrl} alt="" />
                    <AvatarFallback className="text-xs">
                        {user.username.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline">{user.username}</span>
            </MenuTrigger>
            <MenuPopup align="end" className="min-w-48">
                <MenuItem disabled className="cursor-default data-disabled:opacity-100">
                    <div className="flex items-center gap-2">
                        <Avatar className="size-6">
                            <AvatarImage src={avatarUrl} alt="" />
                            <AvatarFallback className="text-xs">
                                {user.username.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                        <span className="text-sm">{user.username}</span>
                    </div>
                </MenuItem>
                <MenuSeparator />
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
                                <div className="flex items-center gap-2">
                                    <Sun />
                                    {t('dashboard:theme_light')}
                                </div>
                            </MenuRadioItem>
                            <MenuRadioItem value="dark">
                                <div className="flex items-center gap-2">
                                    <Moon />
                                    {t('dashboard:theme_dark')}
                                </div>
                            </MenuRadioItem>
                            <MenuRadioItem value="system">
                                <div className="flex items-center gap-2">
                                    <Laptop />
                                    {t('dashboard:theme_system')}
                                </div>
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
                                    <div className="flex items-center gap-2">
                                        <span className="inline-block w-6 h-4 rounded shrink-0 overflow-hidden">
                                            <l.Flag style={{ width: '100%', height: '100%' }} />
                                        </span>
                                        {l.label}
                                    </div>
                                </MenuRadioItem>
                            ))}
                        </MenuRadioGroup>
                    </MenuSubPopup>
                </MenuSub>
                <MenuSeparator />
                <MenuItem render={<Link to="/settings/account" />}>
                    <Settings />
                    {t('dashboard:settings')}
                </MenuItem>
                {user.role === 'admin' && (
                    <MenuItem render={<Link to="/dashboard/settings" />}>
                        <Server />
                        {t('dashboard:title')}
                    </MenuItem>
                )}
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
    const { name, logoUrl } = useBranding();

    return (
        <header className="pointer-events-none sticky top-0 z-40 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
            <div className="pointer-events-auto mx-auto flex h-14 max-w-280 items-center justify-between gap-4 rounded-full border bg-background/72 ps-3 pe-2 shadow-lg shadow-black/5 backdrop-blur-xl supports-backdrop-filter:bg-background/56 dark:shadow-black/30">
                <Link
                    to="/"
                    className="flex min-w-0 items-center gap-2 rounded-full font-semibold text-lg tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <img src={logoUrl} alt="" className="size-8 shrink-0" />
                    <span className="truncate">{name}</span>
                </Link>
                {user && (
                    <nav className="flex items-center gap-1">
                        <NavButton to="/" icon={<House />} label={t('common:home')} />
                        <NavButton to="/library" icon={<Library />} label={t('common:library')} />
                        <NavButton to="/search" icon={<Search />} label={t('common:search')} />
                        <UserMenu />
                    </nav>
                )}
            </div>
        </header>
    );
}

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
