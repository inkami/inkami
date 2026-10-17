import { type ReactNode } from 'react';

interface UnProtectedRouteProps {
    children: ReactNode;
}

export default function UnProtectedRoute({ children }: UnProtectedRouteProps) {
    return <>{children}</>;
}
