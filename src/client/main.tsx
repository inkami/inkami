import { BrowserRouter, Route, Routes } from 'react-router';
import ReactDOM from 'react-dom/client';
import Main from './components/pages/Main/Main';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import MangaPage from './components/pages/Manga/MangaPage';
import Reader from './components/pages/Reader/Reader';
import RegisterPage from './components/pages/Register/RegisterPage';
import LoginPage from './components/pages/Login/LoginPage';
import ProtectedRoute from './components/pages/ProtectedRoute';
import DashboardPage from './components/pages/Dashboard/DashboardPage';
import NotFoundPage from './components/pages/404/404';

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <QueryClientProvider client={queryClient}>
        <BrowserRouter>
            <Routes>
                {/* Public routes */}
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/login" element={<LoginPage />} />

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
