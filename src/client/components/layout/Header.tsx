import { Link } from 'react-router';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import ProfilePicture from '../common/ProfilePicture';
import ThemeToggle from '../common/ThemeToggle';

const Header = () => {
    const { data: user, isLoading, isError } = useCurrentUser();

    return (
        <>
            <div className="h-24 md:h-0" />
            <header className="fixed top-0 left-0 w-full md:relative px-4 md:px-0 py-6 mb-4 z-20">
                <div className="absolute md:hidden inset-0 h-[200%] bg-background/100 backdrop-blur-xl [mask-image:linear-gradient(to_bottom,black,transparent)] pointer-events-none" />

                <div className="flex justify-between items-center relative z-10">
                    <Link
                        to={'/'}
                        className="flex items-center gap-1 text-xl md:text-3xl font-bold"
                    >
                        <img src="/logo.svg" alt="Inkami Logo" className="h-8 md:h-12" />
                        Inkami
                    </Link>
                    <nav className="space-x-4 flex items-center">
                        <ThemeToggle />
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
                            <Link to="/login" className="text-lg font-semibold hover:underline">
                                Login
                            </Link>
                        )}
                    </nav>
                </div>
            </header>
        </>
    );
};

export default Header;
