import { ReactNode } from 'react';
import { useTheme } from '../../hooks/useTheme';

interface UnProtectedRouteProps {
    children: ReactNode;
}

export default function UnProtectedRoute({ children }: UnProtectedRouteProps) {
    useTheme();
    return <>{children}</>;
}
