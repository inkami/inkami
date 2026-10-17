import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { AuthCard } from './AuthCard';

async function register(payload: { username: string; password: string; repeatPassword: string }) {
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

export default function RegisterPage() {
    const { t } = useTranslation(['misc', 'common']);
    const navigate = useNavigate();
    useDocumentTitle(t('misc:register'));
    const [password, setPassword] = useState('');

    const mutation = useMutation({
        mutationFn: register,
        onSuccess: () => navigate('/login', { replace: true }),
    });

    return (
        <AuthCard title={t('misc:register')}>
            <Form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    mutation.mutate({
                        username: String(data.get('username') ?? ''),
                        password: String(data.get('password') ?? ''),
                        repeatPassword: String(data.get('repeatPassword') ?? ''),
                    });
                }}
            >
                {mutation.error && (
                    <Alert variant="error">
                        <CircleAlert />
                        <AlertDescription>{mutation.error.message}</AlertDescription>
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
                        pattern="[a-zA-Z0-9_]+"
                        autoFocus
                        required
                    />
                    <FieldError match="patternMismatch">{t('misc:username_rules')}</FieldError>
                </Field>
                <Field>
                    <FieldLabel>{t('misc:password').replace(/:$/, '')}</FieldLabel>
                    <Input
                        name="password"
                        type="password"
                        placeholder={t('misc:enter_password')}
                        autoComplete="new-password"
                        minLength={3}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                    <FieldError match="tooShort">{t('misc:password_min_length')}</FieldError>
                </Field>
                <Field
                    validate={(value) =>
                        value !== password ? t('misc:passwords_do_not_match') : null
                    }
                >
                    <FieldLabel>{t('misc:repeat_password').replace(/:$/, '')}</FieldLabel>
                    <Input
                        name="repeatPassword"
                        type="password"
                        placeholder={t('misc:enter_repeat_password')}
                        autoComplete="new-password"
                        required
                    />
                    <FieldError />
                </Field>
                <Button type="submit" className="mt-2" loading={mutation.isPending}>
                    {t('misc:register')}
                </Button>
                <Button
                    variant="link"
                    size="sm"
                    className="text-muted-foreground"
                    render={<Link to="/login" />}
                >
                    {t('misc:already_have_account')}
                </Button>
            </Form>
        </AuthCard>
    );
}
