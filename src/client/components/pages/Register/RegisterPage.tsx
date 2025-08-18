import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import Page from "../Page";

interface RegisterForm {
    username: string;
    password: string;
    repeatPassword: string;
}

const register = async (formData: RegisterForm) => {
    const res = await fetch("/register", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(formData),
    });

    if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Registration failed");
    }

    return res.json();
};

const RegisterPage = () => {
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);

    const mutation = useMutation({
        mutationFn: register,
        onSuccess: () => {
            navigate("/login");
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
        console.log("Form data:", Object.fromEntries(formData.entries()));
        const payload: RegisterForm = {
            username: formData.get("username") as string,
            password: formData.get("password") as string,
            repeatPassword: formData.get("repeatPassword") as string,
        };
        setError(null);
        mutation.mutate(payload);
    };
    return (
        <Page title="Register">
            <main className="h-full w-full flex items-center justify-center md:-mt-30">
                <div className="card p-9 w-100">
                    <h1 className="text-2xl font-bold mb-4 text-center">
                        Register
                    </h1>
                    <form
                        className="flex flex-col"
                        id="register-form"
                        onSubmit={handleSubmit}
                    >
                        <div className="grid gap-3 mb-6">
                            <label htmlFor="username">Username:</label>
                            <input
                                className="input"
                                form="register-form"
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
                                form="register-form"
                                type="password"
                                id="password"
                                name="password"
                                placeholder="Enter your password"
                                minLength={3}
                                required
                            />
                        </div>
                        <div className="grid gap-3 mb-6">
                            <label htmlFor="password">Repeat Password:</label>
                            <input
                                className="input"
                                form="register-form"
                                type="password"
                                id="repeatPassword"
                                name="repeatPassword"
                                placeholder="Repeat your password"
                                minLength={3}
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
                            {mutation.isPending ? "Loading..." : "Register"}
                        </button>
                    </form>
                </div>
            </main>
        </Page>
    );
};

export default RegisterPage;
