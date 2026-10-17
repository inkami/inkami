import { Link } from 'react-router';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import ProfilePicture from '../common/ProfilePicture';
import { House, LogIn, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';

// Show borders for debugging (I'm leaving this here so I don't have to readd the borders when I'm updating the header...)
const SHOW_BORDERS = false;

const Header = () => {
    const { t } = useTranslation(['common']);
    const { data: user, isLoading, isError } = useCurrentUser();

    // Update the logo when the theme changes
    const [themeChanged, setThemeChanged] = useState(0);
    useEffect(() => {
        const onThemeChange = () => setThemeChanged((c) => c + 1);
        window.addEventListener('themechange', onThemeChange);

        return () => {
            window.removeEventListener('themechange', onThemeChange);
        };
    }, []);

    return (
        <>
            {/* Safe area padding when header is fixed */}
            <div
                className={`h-safe md:h-0 md:hidden ${SHOW_BORDERS ? 'border-purple-500 border-2' : ''}`}
            />

            <header
                className={`fixed top-0 left-0 right-0 md:relative px-4 md:px-0 py-6 md:py-6 mb-4 z-20 pt-safe md:pt-6 ${SHOW_BORDERS ? 'border-pink-500 border-2' : ''}`}
            >
                {/* Background blur when header is fixed */}
                <div className="absolute md:hidden inset-0 h-[120%] bg-background/10 backdrop-blur-xl [mask-image:linear-gradient(to_bottom,black_70%,transparent_100%)] border-none pointer-events-none" />

                <div
                    className={`flex justify-between items-center relative z-10 ${SHOW_BORDERS ? 'border-blue-500 border-2' : ''}`}
                >
                    <Link
                        to={'/'}
                        className="flex items-center gap-1 text-xl md:text-3xl font-bold"
                    >
                        <img
                            src={`/api/v1/logo?theme=${themeChanged}`}
                            alt="Inkami Logo"
                            className="h-8 md:h-12"
                        />
                        Inkami
                    </Link>
                    <nav className="flex items-center">
                        <Link to="/" className="btn-ghost">
                            <House />
                            <span className="hidden sm:inline">{t('common:home')}</span>
                        </Link>
                        <Link to="/search" className="btn-ghost">
                            <Search />
                            <span className="hidden sm:inline">{t('common:search')}</span>
                        </Link>
                        {user && !isLoading && !isError ? (
                            <Link
                                to="/dashboard"
                                className="flex items-center gap-2 text-base btn-ghost"
                            >
                                <span className="hidden sm:inline">{user.username || 'User'}</span>
                                <ProfilePicture
                                    profile_picture={`/api/v1/users/${user.id}/profile-picture?ts=${new Date().getTime()}`}
                                    username={user.username}
                                    height={6}
                                    className="h-6 w-6"
                                />
                            </Link>
                        ) : (
                            <Link
                                to="/login"
                                className="btn-ghost text-lg font-semibold hover:underline"
                            >
                                <LogIn />
                            </Link>
                        )}
                    </nav>
                </div>
            </header>
        </>
    );
};

export default Header;
