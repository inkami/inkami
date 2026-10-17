export interface LoginPayload {
    username: string;
    password: string;
    totpToken?: string;
    backupCode?: string;
}

export interface LoginResponse {
    requiresTOTP?: boolean;
    accessToken?: string;
}

export async function login(payload: LoginPayload): Promise<LoginResponse> {
    const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        if (data?.requiresTOTP) return { requiresTOTP: true };
        throw new Error(data?.error || 'Login failed');
    }
    return data;
}

export async function register(payload: {
    username: string;
    password: string;
    repeatPassword: string;
}) {
    const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Registration failed');
    return data;
}
