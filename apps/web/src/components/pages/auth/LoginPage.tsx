import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import { setAccessToken } from '@/auth/tokenStore';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { OTPField, OTPFieldInput } from '@/components/ui/otp-field';
import { AuthCard } from './AuthCard';

interface LoginPayload {
    username: string;
    password: string;
    totpToken?: string;
    backupCode?: string;
}

interface LoginResponse {
    requiresTOTP?: boolean;
    accessToken?: string;
}

async function login(payload: LoginPayload): Promise<LoginResponse> {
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

const OTP_LENGTH = 6;

export default function LoginPage() {
    const { t } = useTranslation(['misc', 'common']);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    useDocumentTitle(t('misc:login'));

    const [credentials, setCredentials] = useState<{ username: string; password: string }>();
    const [step, setStep] = useState<'password' | 'totp' | 'backup'>('password');
    const [code, setCode] = useState('');

    const mutation = useMutation({
        mutationFn: login,
        onSuccess: (data) => {
            if (data.requiresTOTP) {
                setStep('totp');
                return;
            }
            if (data.accessToken) setAccessToken(data.accessToken);
            void queryClient.invalidateQueries({ queryKey: ['me'] });
            navigate('/', { replace: true });
        },
    });

    const error =
        mutation.error?.message === 'TOTP verification required' ? null : mutation.error?.message;

    const submitCode = (value = code) => {
        if (!credentials) return;
        mutation.mutate({
            ...credentials,
            ...(step === 'backup' ? { backupCode: value.trim() } : { totpToken: value }),
        });
    };

    if (step !== 'password') {
        return (
            <AuthCard title={t('misc:login_2fa')} description={t('misc:login_2fa_desc')}>
                <Form
                    className="flex flex-col gap-5"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submitCode();
                    }}
                >
                    {error && (
                        <Alert variant="error">
                            <CircleAlert />
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                    {step === 'totp' ? (
                        <Field className="items-center">
                            <FieldLabel>{t('misc:verification_code')}</FieldLabel>
                            <OTPField
                                length={OTP_LENGTH}
                                value={code}
                                onValueChange={setCode}
                                onValueComplete={(value: string) => submitCode(value)}
                                autoFocus
                            >
                                {Array.from({ length: OTP_LENGTH }, (_, i) => (
                                    <OTPFieldInput
                                        key={i}
                                        aria-label={`${t('misc:verification_code')} ${i + 1}`}
                                    />
                                ))}
                            </OTPField>
                        </Field>
                    ) : (
                        <Field>
                            <FieldLabel>{t('misc:backup_code')}</FieldLabel>
                            <Input
                                value={code}
                                onChange={(e) => setCode(e.target.value)}
                                placeholder="XXXX-XXXX"
                                className="text-center tracking-widest"
                                autoComplete="one-time-code"
                                autoFocus
                            />
                        </Field>
                    )}
                    <Button
                        type="submit"
                        loading={mutation.isPending}
                        disabled={step === 'totp' ? code.length !== OTP_LENGTH : !code.trim()}
                    >
                        {t('misc:verify_and_login')}
                    </Button>
                    <div className="flex flex-col items-center gap-1 text-sm">
                        <Button
                            variant="link"
                            size="sm"
                            onClick={() => {
                                setStep(step === 'totp' ? 'backup' : 'totp');
                                setCode('');
                                mutation.reset();
                            }}
                        >
                            {step === 'totp'
                                ? t('misc:use_backup_code')
                                : t('misc:back_to_verification')}
                        </Button>
                        <Button
                            variant="link"
                            size="sm"
                            className="text-muted-foreground"
                            onClick={() => {
                                setStep('password');
                                setCode('');
                                mutation.reset();
                            }}
                        >
                            {t('misc:back_to_login')}
                        </Button>
                    </div>
                </Form>
            </AuthCard>
        );
    }

    return (
        <AuthCard title={t('misc:login')}>
            <Form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    const creds = {
                        username: String(data.get('username') ?? ''),
                        password: String(data.get('password') ?? ''),
                    };
                    setCredentials(creds);
                    mutation.mutate(creds);
                }}
            >
                {error && (
                    <Alert variant="error">
                        <CircleAlert />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                <Field>
                    <FieldLabel>{t('misc:username').replace(/:$/, '')}</FieldLabel>
                    <Input
                        name="username"
                        placeholder={t('misc:enter_username')}
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        autoFocus
                        required
                    />
                </Field>
                <Field>
                    <FieldLabel>{t('misc:password').replace(/:$/, '')}</FieldLabel>
                    <Input
                        name="password"
                        type="password"
                        placeholder={t('misc:enter_password')}
                        autoComplete="current-password"
                        required
                    />
                </Field>
                <Button type="submit" className="mt-2" loading={mutation.isPending}>
                    {t('misc:login')}
                </Button>
                <Button
                    variant="link"
                    size="sm"
                    className="text-muted-foreground"
                    render={
                        <a
                            href="https://inkami.org/docs/guides/pwd_reset/"
                            target="_blank"
                            rel="noopener noreferrer"
                        />
                    }
                >
                    {t('misc:forgot_admin_credentials')}
                </Button>
            </Form>
        </AuthCard>
    );
}
