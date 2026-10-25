import { StrictMode, Suspense, lazy, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ThemeProvider } from '@/components/theme-provider.tsx';
import { ToastProvider } from '@/components/ui/toast';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoadingState } from '@/components/common/StateViews';
import ProtectedRoute from './components/pages/ProtectedRoute.tsx';
import UnProtectedRoute from './components/pages/UnprotectedRoute.tsx';
import HomePage from './components/pages/home/HomePage.tsx';
import { AuthLayout } from './components/pages/auth/AuthLayout.tsx';
import { SetupGate } from './components/pages/setup/SetupGate.tsx';
import i18n from './i18n';

import './index.css';

// Pages other than home load on demand.
const LibraryPage = lazy(() => import('./components/pages/librarypage/LibraryPage.tsx'));
const SeriesPage = lazy(() => import('./components/pages/series/SeriesPage.tsx'));
const SearchPage = lazy(() => import('./components/pages/search/SearchPage.tsx'));
const LoginPage = lazy(() => import('./components/pages/auth/LoginPage.tsx'));
const RegisterPage = lazy(() => import('./components/pages/auth/RegisterPage.tsx'));
const ReaderPage = lazy(() => import('./components/pages/reader/ReaderPage.tsx'));
const SettingsPage = lazy(() => import('./components/pages/settings/SettingsPage.tsx'));
const DashboardPage = lazy(() => import('./components/pages/dashboard/DashboardPage.tsx'));
const SetupPage = lazy(() => import('./components/pages/setup/SetupPage.tsx'));
const NotFoundPage = lazy(() => import('./components/pages/NotFoundPage.tsx'));

const queryClient = new QueryClient();

const HtmlDirSync = () => {
    useEffect(() => {
        const updateDir = () => {
            const rtl =
                i18n.language && ['ar', 'fa', 'he', 'ur'].includes(i18n.language.split('-')[0]);
            document.documentElement.setAttribute('lang', i18n.language);
            document.documentElement.setAttribute('dir', rtl ? 'rtl' : 'ltr');
        };
        updateDir();
        i18n.on('languageChanged', updateDir);
        return () => i18n.off('languageChanged', updateDir);
    }, []);
    return null;
};

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <ThemeProvider>
                <ToastProvider>
                    <HtmlDirSync />
                    <BrowserRouter>
                        {/* Translations load lazily and suspend until ready. */}
                        <Suspense fallback={<LoadingState className="min-h-dvh" />}>
                            <Routes>
                                <Route
                                    element={
                                        <UnProtectedRoute>
                                            <AuthLayout />
                                        </UnProtectedRoute>
                                    }
                                >
                                    <Route path="/login" element={<LoginPage />} />
                                    <Route path="/register" element={<RegisterPage />} />
                                </Route>

                                <Route
                                    element={
                                        <ProtectedRoute>
                                            <AuthLayout />
                                        </ProtectedRoute>
                                    }
                                >
                                    <Route path="/setup" element={<SetupPage />} />
                                </Route>

                                <Route
                                    element={
                                        <ProtectedRoute>
                                            <SetupGate>
                                                <AppLayout />
                                            </SetupGate>
                                        </ProtectedRoute>
                                    }
                                >
                                    <Route index element={<HomePage />} />
                                    <Route path="/library" element={<LibraryPage />} />
                                    <Route path="/search" element={<SearchPage />} />
                                    <Route path="/series/:seriesid" element={<SeriesPage />} />
                                    <Route path="/settings" element={<SettingsPage />} />
                                    <Route path="/settings/:section" element={<SettingsPage />} />
                                    <Route path="/dashboard" element={<DashboardPage />} />
                                    <Route path="/dashboard/:section" element={<DashboardPage />} />
                                </Route>

                                <Route
                                    path="/reader/:bookid"
                                    element={
                                        <ProtectedRoute>
                                            <ReaderPage />
                                        </ProtectedRoute>
                                    }
                                />

                                <Route element={<AppLayout />}>
                                    <Route path="*" element={<NotFoundPage />} />
                                </Route>
                            </Routes>
                        </Suspense>
                    </BrowserRouter>
                </ToastProvider>
            </ThemeProvider>
        </QueryClientProvider>
    </StrictMode>
);
