import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { LoadingState } from '@/components/common/StateViews';
import { useSetupStatus } from '@/hooks/useSetupStatus';

export function SetupGate({ children }: { children: ReactNode }) {
    const { loading, setupRequired } = useSetupStatus();

    if (loading) return <LoadingState className="min-h-dvh" />;
    if (setupRequired) return <Navigate to="/setup" replace />;
    return <>{children}</>;
}
