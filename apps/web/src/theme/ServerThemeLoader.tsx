import React, { useEffect } from 'react';
import { ServerTheme } from '@inkami/shared/interfaces/ServerTheme';

const applyServerTheme = (theme: ServerTheme | undefined) => {
    if (!theme) return;

    let lightOrDarkMode = localStorage.getItem('theme');
    if (lightOrDarkMode === 'system')
        lightOrDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';

    const root = document.documentElement;

    const colors = lightOrDarkMode === 'dark' ? theme.colors.dark : theme.colors.light;
    console.log('Applying server theme colors for mode:', lightOrDarkMode, colors);
    if (colors && typeof colors === 'object') {
        for (const [key, value] of Object.entries(colors)) {
            try {
                const varName = key.startsWith('--') ? key : `--${key}`;
                root.style.setProperty(varName, String(value));
            } catch (err) {
                console.warn('Failed to apply server theme variable', key, err);
            }
        }
    }
};

const ServerThemeLoader: React.FC = () => {
    useEffect(() => {
        let mounted = true;

        const fetchAndApply = async () => {
            try {
                const res = await fetch('/api/v1/themes/activeTheme');
                if (!res.ok) throw new Error('Failed to fetch public settings');
                const data = await res.json();
                if (!mounted) return;
                applyServerTheme(data as ServerTheme);
            } catch (err: any) {
                console.info('No server theme applied:', err?.message || err);
            }
        };

        fetchAndApply();

        const onThemeChange = () => fetchAndApply();
        window.addEventListener('themechange', onThemeChange);

        const onStorage = (e: StorageEvent) => {
            if (e.key === 'theme') fetchAndApply();
        };
        window.addEventListener('storage', onStorage);

        const mql = window.matchMedia('(prefers-color-scheme: dark)');
        const onMqlChange = () => fetchAndApply();
        mql.addEventListener('change', onMqlChange);

        return () => {
            mounted = false;
            window.removeEventListener('themechange', onThemeChange);
            window.removeEventListener('storage', onStorage);
            mql.removeEventListener('change', onMqlChange);
        };
    }, []);

    return null;
};

export default ServerThemeLoader;
