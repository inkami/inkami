import { BrowserRouter, Route, Routes } from 'react-router';
import ReactDOM from 'react-dom/client';
import Main from './components/pages/Main/Main';
import ServerThemeLoader from './theme/ServerThemeLoader';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import MangaPage from './components/pages/Manga/MangaPage';
import Reader from './components/pages/Reader/Reader';
import RegisterPage from './components/pages/Register/RegisterPage';
import LoginPage from './components/pages/Login/LoginPage';
import ProtectedRoute from './components/pages/ProtectedRoute';
import DashboardPage from './components/pages/Dashboard/DashboardPage';
import NotFoundPage from './components/pages/404/404';
import { useEffect } from 'react';
import i18n from '../i18n';
import UnProtectedRoute from './components/pages/UnprotectedRoute';
import SearchPage from './components/pages/Search/SearchPage';

const queryClient = new QueryClient();

const HtmlDirSync = () => {
    useEffect(() => {
        const updateDir = () => {
            console.log('lang', i18n.language);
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

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <QueryClientProvider client={queryClient}>
        <HtmlDirSync />
        <ServerThemeLoader />
        <BrowserRouter>
            <Routes>
                {/* Public routes */}
                <Route
                    path="/register"
                    element={
                        <UnProtectedRoute>
                            <RegisterPage />
                        </UnProtectedRoute>
                    }
                />
                <Route
                    path="/login"
                    element={
                        <UnProtectedRoute>
                            <LoginPage />
                        </UnProtectedRoute>
                    }
                />

                {/* Protected routes */}
                <Route
                    path="/"
                    element={
                        <ProtectedRoute>
                            <Main />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/manga/:mangaid"
                    element={
                        <ProtectedRoute>
                            <MangaPage />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/search"
                    element={
                        <ProtectedRoute>
                            <SearchPage />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/reader/:chapterid"
                    element={
                        <ProtectedRoute>
                            <Reader />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/dashboard"
                    element={
                        <ProtectedRoute>
                            <DashboardPage />
                        </ProtectedRoute>
                    }
                />
                <Route path="*" element={<NotFoundPage />} />
            </Routes>
        </BrowserRouter>
    </QueryClientProvider>
);
