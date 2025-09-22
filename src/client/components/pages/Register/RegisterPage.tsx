import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import Page from '../Page';
import { useTranslation } from 'react-i18next';
import Header from '../../layout/Header';
import Footer from '../../layout/Footer';

interface RegisterForm {
    username: string;
    password: string;
    repeatPassword: string;
}

const register = async (formData: RegisterForm, failMsgFallback: string) => {
    const res = await fetch('/register', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(formData),
    });

    if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || failMsgFallback);
    }

    return res.json();
};

const RegisterPage = () => {
    const { t } = useTranslation(['common', 'misc']);
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);

    const mutation = useMutation({
        mutationFn: (formData: RegisterForm) => register(formData, t('misc:registration_failed')),
        onSuccess: () => {
            navigate('/login');
        },
        onError: (err: unknown) => {
            if (err instanceof Error) {
                setError(err.message);
            } else {
                setError(t('common:something_went_wrong'));
            }
        },
    });

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        console.log('Form data:', Object.fromEntries(formData.entries()));
        const payload: RegisterForm = {
            username: formData.get('username') as string,
            password: formData.get('password') as string,
            repeatPassword: formData.get('repeatPassword') as string,
        };
        setError(null);
        mutation.mutate(payload);
    };

    return (
        <Page title="Register">
            <Header />

            <main className="absolute inset-0 md:relative h-full w-full flex items-center justify-center md:-mt-30">
                <div className="card p-9 w-90">
                    <h1 className="text-2xl font-bold mb-4 text-center">{t('misc:register')}</h1>
                    <form className="flex flex-col" id="register-form" onSubmit={handleSubmit}>
                        <div className="grid gap-3 mb-6">
                            <label htmlFor="username">{t('misc:username')}</label>
                            <input
                                className="input"
                                form="register-form"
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
                            <label htmlFor="password">{t('misc:password')}</label>
                            <input
                                className="input"
                                form="register-form"
                                type="password"
                                id="password"
                                name="password"
                                placeholder={t('misc:enter_password')}
                                minLength={3}
                                required
                            />
                        </div>
                        <div className="grid gap-3 mb-6">
                            <label htmlFor="password">{t('misc:repeat_password')}</label>
                            <input
                                className="input"
                                form="register-form"
                                type="password"
                                id="repeatPassword"
                                name="repeatPassword"
                                placeholder={t('misc:enter_repeat_password')}
                                minLength={3}
                                required
                            />
                        </div>
                        {error && <p className="text-red-500 mb-3 text-center">{error}</p>}
                        <button className="btn" type="submit" disabled={mutation.isPending}>
                            {mutation.isPending ? t('common:saving') : t('misc:register')}
                        </button>
                    </form>
                </div>
            </main>

            <Footer />
        </Page>
    );
};

export default RegisterPage;
