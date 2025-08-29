type Listener = (t: string | null) => void;

let _token: string | null = null;
const listeners = new Set<Listener>();
const bc = typeof window !== 'undefined' ? new BroadcastChannel('auth') : null;

export function getAccessToken() {
    return _token;
}

export function setAccessToken(token: string | null) {
    _token = token;
    listeners.forEach((l) => l(_token));
    bc?.postMessage({ type: 'token', token });
}

export function onTokenChange(fn: Listener) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

bc?.addEventListener('message', (e) => {
    if (e.data?.type === 'token') {
        _token = e.data.token ?? null;
        listeners.forEach((l) => l(_token));
    }
});
