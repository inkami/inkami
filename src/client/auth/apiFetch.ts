import { getAccessToken } from '../auth/tokenStore';
import { ensureFreshToken, clearAuth } from '../auth/refresh';

export class UnauthorizedError extends Error {}

export async function apiFetch<T>(
    input: RequestInfo | URL,
    init: RequestInit = {},
    opts: { retryOn401?: boolean } = { retryOn401: true }
): Promise<T> {
    const token = getAccessToken();

    const res = await fetch(input, {
        ...init,
        headers: {
            ...(init.headers || {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': (init.headers as any)?.['Content-Type'] ?? 'application/json',
        },
    });

    if (res.status !== 401) {
        if (!res.ok) {
            const text = await res.json().catch(() => '');
            throw new Error(text?.error || res.statusText);
        }
        return (await parseBody<T>(res))!;
    }

    if (!opts.retryOn401) {
        throw new UnauthorizedError('Unauthorized');
    }

    const newToken = await ensureFreshToken();
    if (!newToken) {
        clearAuth();
        throw new UnauthorizedError('Unauthorized');
    }

    const res2 = await fetch(input, {
        ...init,
        headers: {
            ...(init.headers || {}),
            Authorization: `Bearer ${newToken}`,
            'Content-Type': (init.headers as any)?.['Content-Type'] ?? 'application/json',
        },
    });

    if (!res2.ok) {
        const text = await res.json().catch(() => '');
        throw new Error(text?.error || res.statusText);
    }

    return (await parseBody<T>(res2))!;
}

async function parseBody<T>(res: Response) {
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) return (await res.json()) as T;
    return (await res.text()) as unknown as T;
}
