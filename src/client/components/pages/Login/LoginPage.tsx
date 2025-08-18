import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import Page from "../Page";

interface LoginForm {
    username: string;
    password: string;
}

const login = async (formData: LoginForm) => {
    const res = await fetch("/login", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(formData),
    });

    if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Login failed");
    }

    return res.json();
};

const LoginPage = () => {
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);

    const mutation = useMutation({
        mutationFn: login,
        onSuccess: () => {
            navigate("/");
        },
        onError: (err: unknown) => {
            if (err instanceof Error) {
                setError(err.message);
            } else {
                setError("Something went wrong");
            }
        },
    });

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const payload: LoginForm = {
            username: formData.get("username") as string,
            password: formData.get("password") as string,
        };
        setError(null);
        mutation.mutate(payload);
    };

    return (
        <Page title="Login">
            <main className="h-full w-full flex items-center justify-center md:-mt-30">
                <div className="card p-9 w-100">
                    <h1 className="text-2xl font-bold mb-4 text-center">
                        Login
                    </h1>
                    <form className="flex flex-col" onSubmit={handleSubmit}>
                        <div className="grid gap-3 mb-6">
                            <label htmlFor="username">Username:</label>
                            <input
                                className="input"
                                type="text"
                                id="username"
                                name="username"
                                placeholder="Enter your username"
                                autoCorrect="off"
                                autoCapitalize="none"
                                spellCheck="false"
                                autoComplete="off"
                                autoFocus
                                required
                            />
                        </div>
                        <div className="grid gap-3 mb-6">
                            <label htmlFor="password">Password:</label>
                            <input
                                className="input"
                                type="password"
                                id="password"
                                name="password"
                                placeholder="Enter your password"
                                required
                            />
                        </div>
                        {error && (
                            <p className="text-red-500 mb-3 text-center">
                                {error}
                            </p>
                        )}
                        <button
                            className="btn"
                            type="submit"
                            disabled={mutation.isPending}
                        >
                            {mutation.isPending ? "Logging in..." : "Login"}
                        </button>
                    </form>
                </div>
            </main>
        </Page>
    );
};

export default LoginPage;
