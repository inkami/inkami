const RegisterPage = () => (
    <main className="h-full w-full flex items-center justify-center md:-mt-30">
        <div className="card p-9 w-100">
            <h1 className="text-2xl font-bold mb-4 text-center">Register</h1>
            <form
                className="flex flex-col"
                method="POST"
                action="/register"
                id="register-form"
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
                <button className="btn" type="submit">
                    Register
                </button>
            </form>
        </div>
    </main>
);

export default RegisterPage;
