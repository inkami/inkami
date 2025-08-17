import { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router";

const fetchMe = async () => {
    const res = await fetch("/api/users/me", {
        credentials: "include",
    });
    if (!res.ok) {
        throw new Error("Not authenticated");
    }
    return res.json();
};

interface ProtectedRouteProps {
    children: ReactNode;
    unauthorizedPage?: ReactNode;
    requiredRole?: string;
}

export default function ProtectedRoute({
    children,
    unauthorizedPage,
    requiredRole,
}: ProtectedRouteProps) {
    const { data, isLoading, isError } = useQuery({
        queryKey: ["me"],
        queryFn: fetchMe,
        retry: false,
    });

    if (isLoading) {
        return <div></div>;
    }

    if (isError || !data) {
        return <Navigate to="/login" replace />;
    }

    if (requiredRole && !data.roles.includes(requiredRole)) {
        return unauthorizedPage || <Navigate to="/unauthorized" replace />;
    }

    return <>{children}</>;
}
