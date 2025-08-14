import { Link } from "react-router";

const Header = () => {
    return (
        <header className="flex justify-between items-center py-4 mb-4">
            <Link to={"/"} className="text-2xl font-bold">
                Inkami
            </Link>
            <nav className="space-x-4 flex items-center">
                <Link
                    to="/dashboard"
                    className="flex items-center gap-3 text-lg font-semibold"
                >
                    <img
                        src="https://strassburger.org/img/pp.png" // Just a placeholder image
                        alt="jan's profile picture"
                        className="size-8 shrink-0 object-cover rounded-full"
                    />
                </Link>
            </nav>
        </header>
    );
};

export default Header;
