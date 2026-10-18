import { Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Languages, Laptop, Moon, Sun } from 'lucide-react';
import { useBranding } from '@/hooks/useBranding';
import { useTheme } from '@/components/theme-provider';
import { LANGUAGES } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/ui/menu';

const THEME_ICONS = { light: Sun, dark: Moon, system: Laptop } as const;

function AuthControls() {
    const { t, i18n } = useTranslation(['dashboard']);
    const { theme, setTheme } = useTheme();
    const ThemeIcon = THEME_ICONS[theme];

    return (
        <div className="flex items-center gap-1">
            <Menu>
                <MenuTrigger
                    render={
                        <Button
                            variant="ghost"
                            size="icon"
                            className="rounded-full"
                            aria-label={t('dashboard:theme')}
                        />
                    }
                >
                    <ThemeIcon />
                </MenuTrigger>
                <MenuPopup align="end">
                    <MenuRadioGroup
                        value={theme}
                        onValueChange={(v) => setTheme(v as typeof theme)}
                    >
                        {(['light', 'dark', 'system'] as const).map((value) => {
                            const Icon = THEME_ICONS[value];
                            return (
                                <MenuRadioItem key={value} value={value}>
                                    <div className="flex items-center gap-2">
                                        <Icon />
                                        {t(`dashboard:theme_${value}`)}
                                    </div>
                                </MenuRadioItem>
                            );
                        })}
                    </MenuRadioGroup>
                </MenuPopup>
            </Menu>
            <Menu>
                <MenuTrigger
                    render={
                        <Button
                            variant="ghost"
                            size="icon"
                            className="rounded-full"
                            aria-label={t('dashboard:language')}
                        />
                    }
                >
                    <Languages />
                </MenuTrigger>
                <MenuPopup align="end">
                    <MenuRadioGroup
                        value={i18n.resolvedLanguage}
                        onValueChange={(v) => void i18n.changeLanguage(v as string)}
                    >
                        {LANGUAGES.map((l) => (
                            <MenuRadioItem key={l.code} value={l.code}>
                                <div className="flex items-center gap-2">
                                    <span className="inline-block h-4 w-6 shrink-0 overflow-hidden rounded">
                                        <l.Flag style={{ width: '100%', height: '100%' }} />
                                    </span>
                                    {l.label}
                                </div>
                            </MenuRadioItem>
                        ))}
                    </MenuRadioGroup>
                </MenuPopup>
            </Menu>
        </div>
    );
}

export function AuthLayout() {
    const { logoUrl } = useBranding();

    return (
        <div className="relative isolate flex min-h-dvh flex-col overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
                <img
                    src={logoUrl}
                    alt=""
                    className="absolute -top-48 left-1/2 size-160 max-w-none -translate-x-1/2 opacity-40 blur-[120px] saturate-150 dark:opacity-30"
                />
            </div>

            <header className="flex justify-end px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
                <AuthControls />
            </header>

            <main className="flex flex-1 items-start justify-center px-4 pt-[6dvh] pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:pt-[10dvh]">
                <Outlet />
            </main>
        </div>
    );
}
