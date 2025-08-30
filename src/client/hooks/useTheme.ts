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

    const setLight = useCallback(() => setTheme('light'), []);
    const setDark = useCallback(() => setTheme('dark'), []);
    const setSystem = useCallback(() => setTheme('system'), []);

    return { theme, setTheme, setLight, setDark, setSystem };
}
