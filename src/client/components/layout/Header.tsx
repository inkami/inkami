import { Link } from 'react-router';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import ProfilePicture from '../common/ProfilePicture';
import ThemeToggle from '../common/ThemeToggle';
import LanguageSelector from '../common/LanguageSelector';
import { LogIn } from 'lucide-react';

// Show borders for debugging (I'm leaving this here so I don't have to readd the borders when I'm updating the header...)
const SHOW_BORDERS = false;

const Header = () => {
    const { data: user, isLoading, isError } = useCurrentUser();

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
                        <img src="/logo.svg" alt="Inkami Logo" className="h-8 md:h-12" />
                        Inkami
                    </Link>
                    <nav className="space-x-3 flex items-center">
                        <ThemeToggle />
                        <LanguageSelector />
                        {user && !isLoading && !isError ? (
                            <Link to="/dashboard" className="flex items-center gap-3 text-base">
                                {user.username || 'User'}
                                <ProfilePicture
                                    profile_picture={user.profile_picture}
                                    username={user.username}
                                    height={8}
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
