import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert, User, UserPlus } from 'lucide-react';
import { setAccessToken } from '@/auth/tokenStore';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { AuthCard, PasswordInput } from './AuthCard';
import { login, register } from './authApi';

async function fetchFirstUserExists(): Promise<{ exists: boolean }> {
    const res = await fetch('/api/v1/users/first-user-exists');
    if (!res.ok) throw new Error(res.statusText);
    return res.json();
}

export default function RegisterPage() {
    const { t } = useTranslation(['misc', 'common']);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    useDocumentTitle(t('misc:register'));
    const [password, setPassword] = useState('');

    const { data: firstUser } = useQuery({
        queryKey: ['first-user-exists'],
        queryFn: fetchFirstUserExists,
        staleTime: 60_000,
    });

    const isSetup = firstUser?.exists === false;

    const mutation = useMutation({
        mutationFn: async (payload: Parameters<typeof register>[0]) => {
            await register(payload);
            return login({ username: payload.username, password: payload.password }).catch(
                () => null
            );
        },
        onSuccess: (session) => {
            void queryClient.invalidateQueries({ queryKey: ['first-user-exists'] });
            if (!session?.accessToken) {
                navigate('/login', { replace: true });
                return;
            }
            setAccessToken(session.accessToken);
            void queryClient.invalidateQueries({ queryKey: ['me'] });
            navigate(isSetup ? '/setup' : '/', { replace: true });
        },
    });

    return (
        <AuthCard
            title={isSetup ? t('misc:setup_title') : t('misc:register')}
            description={isSetup ? t('misc:setup_subtitle') : t('misc:register_subtitle')}
            footer={
                !isSetup && (
                    <Button
                        variant="link"
                        size="sm"
                        className="text-muted-foreground"
                        render={<Link to="/login" />}
                    >
                        {t('misc:already_have_account')}
                    </Button>
                )
            }
        >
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
                    <InputGroup>
                        <InputGroupAddon>
                            <User />
                        </InputGroupAddon>
                        <InputGroupInput
                            name="username"
                            size="lg"
                            placeholder={t('misc:enter_username')}
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            pattern="[a-zA-Z0-9_]+"
                            autoFocus
                            required
                        />
                    </InputGroup>
                    <FieldError match="patternMismatch">{t('misc:username_rules')}</FieldError>
                </Field>
                <Field>
                    <FieldLabel>{t('misc:password').replace(/:$/, '')}</FieldLabel>
                    <PasswordInput
                        name="password"
                        size="lg"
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
                    <PasswordInput
                        name="repeatPassword"
                        size="lg"
                        placeholder={t('misc:enter_repeat_password')}
                        autoComplete="new-password"
                        required
                    />
                    <FieldError />
                </Field>
                <Button type="submit" size="lg" className="mt-2" loading={mutation.isPending}>
                    <UserPlus />
                    {t('misc:create_account')}
                </Button>
            </Form>
        </AuthCard>
    );
}
