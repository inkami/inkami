import { apiFetch } from '@/auth/apiFetch';
import { clearAuth } from '@/auth/refresh';

/** Sends a JSON request through apiFetch, so the access token is attached and refreshed. */
function send<T>(method: string, url: string, body?: unknown): Promise<T> {
    return apiFetch<T>(url, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

export const api = {
    get: <T>(url: string) => apiFetch<T>(url),
    post: <T = void>(url: string, body?: unknown) => send<T>('POST', url, body),
    put: <T = void>(url: string, body?: unknown) => send<T>('PUT', url, body),
    patch: <T = void>(url: string, body?: unknown) => send<T>('PATCH', url, body),
    delete: <T = void>(url: string) => send<T>('DELETE', url),
    /** Sends multipart form data; the browser sets the content type. */
    upload: <T = void>(url: string, method: string, form: FormData) =>
        apiFetch<T>(url, { method, body: form }),
};

export async function logout() {
    try {
        await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
        clearAuth();
        // Full reload, so no cached user data survives the logout.
        window.location.assign('/login');
    }
}
