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
        <>
            <div className="h-24 md:h-0" />
            <header className="fixed top-0 left-0 w-full md:relative px-4 md:px-0 py-6 mb-4 z-20">
                <div className="absolute md:hidden inset-0 h-[200%] bg-background/100 backdrop-blur-xl [mask-image:linear-gradient(to_bottom,black,transparent)] pointer-events-none" />

                <div className="flex justify-between items-center relative z-10">
                    <Link
                        to={"/"}
                        className="flex items-center gap-1 text-xl md:text-3xl font-bold"
                    >
                        <img
                            src="/logo.svg"
                            alt="Inkami Logo"
                            className="h-8 md:h-12"
                        />
                        Inkami
                    </Link>
                    <nav className="space-x-4 flex items-center">
                        {data && !isLoading && !isError ? (
                            <Link
                                to="/dashboard"
                                className="flex items-center gap-3 text-base"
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
                </div>
            </header>
        </>
    );
};

export default Header;
