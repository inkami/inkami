import { setAccessToken } from './tokenStore';

let refreshPromise: Promise<string | null> | null = null;

async function callRefresh(): Promise<string | null> {
    const r = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
            'x-csrf': (window as any).__CSRF || '',
        },
    });

    if (!r.ok) return null;
    const data = await r.json().catch(() => ({}));
    return data?.accessToken ?? null;
}

export async function ensureFreshToken(): Promise<string | null> {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
        const newToken = await callRefresh();
        setAccessToken(newToken);
        return newToken;
    })();

    try {
        return await refreshPromise;
    } finally {
        refreshPromise = null;
    }
}

export function clearAuth() {
    setAccessToken(null);
}
