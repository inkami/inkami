import { ReactNode, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { apiFetch } from '../../auth/apiFetch';
import { Loader2 } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

const fetchMe = async () => {
    const data = await apiFetch<any>('/api/v1/users/me');
    if (!data) throw new Error('Not authenticated');
    return data;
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
    useTheme();

    const { data, isLoading, isError } = useQuery({
        queryKey: ['me'],
        queryFn: fetchMe,
        retry: 1,
        refetchInterval: 5000000,
    });

    const [showSpinner, setShowSpinner] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setShowSpinner(true);
        }, 500);

        return () => clearTimeout(timer);
    }, [isLoading]);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-full w-full">
                {showSpinner && <Loader2 className="animate-spin h-8 w-8" />}
            </div>
        );
    }

    if (isError || !data) {
        return <Navigate to="/login" replace />;
    }

    if (requiredRole && !data.roles.includes(requiredRole)) {
        return unauthorizedPage || <Navigate to="/unauthorized" replace />;
    }

    return <>{children}</>;
}
