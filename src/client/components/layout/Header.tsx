import { useQuery } from "@tanstack/react-query";
import { User } from "lucide-react";
import { Link } from "react-router";

const fetchMe = async () => {
    const res = await fetch("/api/users/me", {
        credentials: "include",
    });
    if (!res.ok) {
        throw new Error("Not authenticated");
    }
    return res.json();
};

const Header = () => {
    const { data, isLoading, isError } = useQuery({
        queryKey: ["me"],
        queryFn: fetchMe,
        retry: false,
    });

    return (
        <header className="flex justify-between items-center py-6 mb-4">
            <Link to={"/"} className="text-2xl font-bold">
                Inkami
            </Link>
            <nav className="space-x-4 flex items-center">
                {data && !isLoading && !isError ? (
                    <Link
                        to="/dashboard"
                        className="flex items-center gap-3 text-sm"
                    >
                        {data.username || "User"}
                        {data.profile_picture ? (
                            <img
                                src={data.profile_picture}
                                alt="Profile"
                                className="w-8 h-8 rounded-full"
                            />
                        ) : (
                            <div className="w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center">
                                <User className="text-gray-600 w-5 h-5" />
                            </div>
                        )}
                    </Link>
                ) : (
                    <Link
                        to="/login"
                        className="text-lg font-semibold hover:underline"
                    >
                        Login
                    </Link>
                )}
            </nav>
        </header>
    );
};

export default Header;
