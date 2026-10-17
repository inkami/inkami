import { ReactNode, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Loader2 } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { apiFetch } from '../../auth/apiFetch';

interface ProtectedRouteProps {
    children: ReactNode;
    unauthorizedPage?: ReactNode;
    requiredRole?: string;
}

const fetchMe = async () => {
    const data = await apiFetch<any>('/api/v1/users/me');
    if (!data) throw new Error('Not authenticated');
    return data;
};

const fetchFirstUserExists = async () => {
    return apiFetch<{ exists: boolean }>('/api/v1/users/first-user-exists');
};

export default function ProtectedRoute({
    children,
    unauthorizedPage,
    requiredRole,
}: ProtectedRouteProps) {
    const navigate = useNavigate();
    useTheme();

    const {
        data: me,
        isLoading: meLoading,
        isError: meError,
    } = useQuery({
        queryKey: ['me'],
        queryFn: fetchMe,
        retry: 1,
        refetchInterval: 5_000_000,
    });

    const {
        data: firstExists,
        isLoading: firstExistsLoading,
        isFetched: firstExistsFetched,
    } = useQuery<{ exists: boolean }>({
        queryKey: ['first-user-exists'],
        queryFn: fetchFirstUserExists,
        enabled: meError || (!meLoading && !me),
        staleTime: 60_000,
    });

    useEffect(() => {
        if ((meError || (!meLoading && !me)) && firstExistsFetched && firstExists) {
            if (firstExists.exists) {
                navigate('/login', { replace: true });
            } else {
                navigate('/register', { replace: true });
            }
        }
    }, [meError, meLoading, me, firstExistsFetched, firstExists, navigate]);

    const [showSpinner, setShowSpinner] = useState(false);
    useEffect(() => {
        const t = setTimeout(() => setShowSpinner(true), 500);
        return () => clearTimeout(t);
    }, [meLoading, firstExistsLoading]);

    const deciding = meLoading || ((meError || (!meLoading && !me)) && firstExistsLoading);
    if (deciding) {
        return (
            <div className="flex items-center justify-center h-full w-full">
                {showSpinner && <Loader2 className="animate-spin h-8 w-8" />}
            </div>
        );
    }

    if (!me) return null;

    if (requiredRole && !me.roles?.includes(requiredRole)) {
        if (unauthorizedPage) return unauthorizedPage;
        navigate('/unauthorized', { replace: true });
        return null;
    }

    return <>{children}</>;
}
