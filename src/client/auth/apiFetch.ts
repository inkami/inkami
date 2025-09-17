// auth/apiFetch.ts
import { getAccessToken } from '../auth/tokenStore';
import { ensureFreshToken, clearAuth } from '../auth/refresh';

export class UnauthorizedError extends Error {}

function shouldSetJsonContentType(init?: RequestInit) {
    const hasBody = init && 'body' in init && init.body != null;
    const isFormData = typeof FormData !== 'undefined' && hasBody && init!.body instanceof FormData;
    const ctProvided = !!(init?.headers as any)?.['Content-Type'];
    return hasBody && !isFormData && !ctProvided;
}

async function parseBody<T>(res: Response) {
    if (res.status === 204) return undefined as unknown as T;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) return (await res.json()) as T;
    const text = await res.text();
    return text as unknown as T;
}

export async function apiFetch<T>(
    input: RequestInfo | URL,
    init: RequestInit = {},
    opts: { retryOn401?: boolean } = { retryOn401: true }
): Promise<T> {
    const token = getAccessToken();

    const headers: Record<string, string> = {
        ...(init.headers as Record<string, string>),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    if (shouldSetJsonContentType(init)) {
        headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(input, { ...init, headers });

    if (res.status !== 401) {
        if (!res.ok) {
            const text = await res.json().catch(async () => await res.text().catch(() => ''));
            throw new Error((text as any)?.error || res.statusText);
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

    const headers2: Record<string, string> = {
        ...(init.headers as Record<string, string>),
        Authorization: `Bearer ${newToken}`,
    };
    if (shouldSetJsonContentType(init)) {
        headers2['Content-Type'] = 'application/json';
    }

    const res2 = await fetch(input, { ...init, headers: headers2 });

    if (!res2.ok) {
        const text2 = await res2.json().catch(async () => await res2.text().catch(() => ''));
        throw new Error((text2 as any)?.error || res2.statusText);
    }

    return (await parseBody<T>(res2))!;
}
