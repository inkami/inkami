import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import OtpInput from 'react-otp-input';
import Page from '../Page';
import { useTranslation } from 'react-i18next';
import Header from '../../layout/Header';
import { AlertTriangle } from 'lucide-react';

interface LoginForm {
    username: string;
    password: string;
    totpToken?: string;
    backupCode?: string;
}

interface LoginResponse {
    message?: string;
    requiresTOTP?: boolean;
}

const login = async (formData: LoginForm): Promise<LoginResponse> => {
    const res = await fetch('/login', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(formData),
    });

    const data = await res.json();

    if (!res.ok) {
        throw new Error(data.error || 'Login failed');
    }

    return data;
};

const LoginPage = () => {
    const { t } = useTranslation(['misc']);
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);
    const [requiresTOTP, setRequiresTOTP] = useState(false);
    const [totpToken, setTotpToken] = useState('');
    const [backupCode, setBackupCode] = useState('');
    const [useBackupCode, setUseBackupCode] = useState(false);
    const [credentials, setCredentials] = useState<{
        username: string;
        password: string;
    } | null>(null);

    const mutation = useMutation({
        mutationFn: login,
        onSuccess: (data) => {
            if (data.requiresTOTP) {
                setRequiresTOTP(true);
            } else {
                navigate('/');
            }
        },
        onError: (err: unknown) => {
            if (err instanceof Error) {
                if (err.message === 'TOTP verification required') {
                    setRequiresTOTP(true);
                    return;
                }
                setError(err.message);
            } else {
                setError('Something went wrong');
            }
        },
    });

    const handleInitialSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const payload: LoginForm = {
            username: formData.get('username') as string,
            password: formData.get('password') as string,
        };

        setCredentials({ username: payload.username, password: payload.password });
        setError(null);
        mutation.mutate(payload);
    };

    const handleTOTPSubmit = () => {
        if (!credentials) return;

        const payload: LoginForm = {
            ...credentials,
            ...(useBackupCode ? { backupCode } : { totpToken }),
        };

        setError(null);
        mutation.mutate(payload);
    };

    const handleBackToLogin = () => {
        setRequiresTOTP(false);
        setTotpToken('');
        setBackupCode('');
        setUseBackupCode(false);
        setCredentials(null);
        setError(null);
    };

    return (
        <Page title="Login">
            <Header />

            <main className="absolute inset-0 md:relative h-full w-full flex items-center justify-center md:-mt-30">
                {!requiresTOTP ? (
                    <div className="card p-9 w-90 gap-0">
                        <img src="/logo.svg" alt="Inkami Logo" className="mb-3 h-16" />
                        <h1 className="text-3xl font-bold mb-4 text-center">{t('misc:login')}</h1>
                        <form className="flex flex-col" onSubmit={handleInitialSubmit}>
                            {error && (
                                <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-lg mb-6">
                                    <AlertTriangle className="h-4 w-4 inline mr-2" />
                                    {error}
                                </div>
                            )}
                            <div className="grid gap-3 mb-6">
                                {/* <label htmlFor="username">{t('misc:username')}</label> */}
                                <input
                                    className="input"
                                    type="text"
                                    id="username"
                                    name="username"
                                    placeholder={t('misc:enter_username')}
                                    autoCorrect="off"
                                    autoCapitalize="none"
                                    spellCheck="false"
                                    autoComplete="off"
                                    autoFocus
                                    required
                                />
                            </div>
                            <div className="grid gap-3 mb-6">
                                {/* <label htmlFor="password">{t('misc:password')}</label> */}
                                <input
                                    className="input"
                                    type="password"
                                    id="password"
                                    name="password"
                                    placeholder={t('misc:enter_password')}
                                    required
                                />
                            </div>
                            <button className="btn" type="submit" disabled={mutation.isPending}>
                                {mutation.isPending ? t('misc:logging_in') : t('misc:login')}
                            </button>
                            <a
                                href="https://inkami.org/docs/guides/pwd_reset/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-4 text-sm text-center text-primary hover:underline"
                            >
                                Forgot your admin credentials?
                            </a>
                        </form>
                    </div>
                ) : (
                    <div className="card p-9 w-120 max-w-85 md:max-w-none">
                        <img src="/logo.svg" alt="Inkami Logo" className=" h-16" />
                        <h1 className="text-2xl font-bold text-center">{t('misc:login_2fa')}</h1>
                        <p className="text-muted-foreground text-center">
                            {t('misc:login_2fa_desc')}
                        </p>

                        <div className="space-y-6">
                            {!useBackupCode ? (
                                <div>
                                    <label className="block text-sm font-medium mb-4 text-center">
                                        {t('misc:verification_code')}
                                    </label>
                                    <div className="flex justify-center mb-4">
                                        <OtpInput
                                            value={totpToken}
                                            onChange={setTotpToken}
                                            shouldAutoFocus
                                            numInputs={6}
                                            renderInput={(props) => (
                                                <input
                                                    {...props}
                                                    className="min-w-8 md:min-w-12 w-8 md:w-12 min-h-12 md:min-h-16 mx-1 md:mx-2 text-xl md:text-2xl font-bold text-center border border-border rounded-md focus:border-primary focus:outline-none bg-background text-foreground [caret-color:transparent]"
                                                    onKeyDown={(e) => {
                                                        if (
                                                            e.key === 'Enter' &&
                                                            totpToken.length === 6
                                                        ) {
                                                            handleTOTPSubmit();
                                                        }
                                                    }}
                                                />
                                            )}
                                        />
                                    </div>
                                    <p className="text-center text-sm text-muted-foreground mb-4">
                                        {t('misc:cant_access_your_authenticator_app')}{' '}
                                        <button
                                            type="button"
                                            className="text-primary hover:underline"
                                            onClick={() => {
                                                setUseBackupCode(true);
                                                setTotpToken('');
                                            }}
                                        >
                                            {t('misc:use_backup_code')}
                                        </button>
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium mb-2">
                                        {t('misc:backup_code')}
                                    </label>
                                    <input
                                        className="input w-full text-center text-lg tracking-wider"
                                        type="text"
                                        value={backupCode}
                                        onChange={(e) => setBackupCode(e.target.value)}
                                        placeholder="XXXX-XXXX"
                                        autoFocus
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && backupCode.trim()) {
                                                handleTOTPSubmit();
                                            }
                                        }}
                                    />
                                    <p className="text-center text-sm text-muted-foreground mt-2">
                                        <button
                                            type="button"
                                            className="text-primary hover:underline"
                                            onClick={() => {
                                                setUseBackupCode(false);
                                                setBackupCode('');
                                            }}
                                        >
                                            {t('misc:back_to_verification')}
                                        </button>
                                    </p>
                                </div>
                            )}

                            {error && <p className="text-red-500 text-center">{error}</p>}

                            <div className="space-y-3">
                                <button
                                    className="btn w-full"
                                    onClick={handleTOTPSubmit}
                                    disabled={
                                        mutation.isPending ||
                                        (!useBackupCode && totpToken.length !== 6) ||
                                        (useBackupCode && !backupCode.trim())
                                    }
                                >
                                    {t(mutation.isPending ? 'verifying' : 'verify_and_login')}
                                </button>
                                <button
                                    className="btn-secondary w-full"
                                    onClick={handleBackToLogin}
                                    disabled={mutation.isPending}
                                >
                                    {t('misc:back_to_login')}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </Page>
    );
};

export default LoginPage;
