import { House, LayoutDashboard } from "lucide-react";
import { Link } from "react-router";

const Header = () => {
    return (
        <header className="flex justify-between items-center py-4 mb-4">
            <h1 className="text-2xl font-bold">Inkami</h1>
            <nav className="space-x-4">
                <Link to="/" className="btn-outline">
                    <House />
                    Home
                </Link>
                <Link to="/dashboard" className="btn-outline">
                    <LayoutDashboard />
                    Dashboard
                </Link>
            </nav>
        </header>
    );
};

export default Header;
