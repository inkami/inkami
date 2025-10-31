import { useEffect, useState, useCallback } from 'react';

type Theme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme';

export function useTheme() {
    const [theme, setTheme] = useState<Theme>(() => {
        const saved = localStorage.getItem(STORAGE_KEY) as Theme | null;
        return saved ?? 'system';
    });

    useEffect(() => {
        const root = document.documentElement;

        root.removeAttribute('data-theme');

        if (theme === 'dark') root.setAttribute('data-theme', 'dark');
        if (theme === 'light') root.setAttribute('data-theme', 'light');

        localStorage.setItem(STORAGE_KEY, theme);
    }, [theme]);

    useEffect(() => {
        if (theme !== 'system') return;

        const mql = window.matchMedia('(prefers-color-scheme: dark)');
        const apply = () => {
            const root = document.documentElement;
            root.removeAttribute('data-theme');
        };

        apply();
        mql.addEventListener('change', apply);
        return () => mql.removeEventListener('change', apply);
    }, [theme]);

    const setThemeWithEvent = useCallback(
        (value: React.SetStateAction<Theme>) => {
            setTheme(value);

            let newTheme: Theme;
            if (typeof value === 'function') newTheme = (value as (prev: Theme) => Theme)(theme);
            else newTheme = value;

            try {
                // Dispatch a custom event to notify other listeners
                window.dispatchEvent(new CustomEvent('themechange', { detail: newTheme }));
            } catch {
                // ignore
            }
        },
        [theme]
    );

    const setLight = useCallback(() => setThemeWithEvent('light'), [setThemeWithEvent]);
    const setDark = useCallback(() => setThemeWithEvent('dark'), [setThemeWithEvent]);
    const setSystem = useCallback(() => setThemeWithEvent('system'), [setThemeWithEvent]);

    return { theme, setTheme: setThemeWithEvent, setLight, setDark, setSystem };
}
