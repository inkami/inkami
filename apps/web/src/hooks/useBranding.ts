import { useQueryClient } from '@tanstack/react-query';
import { useApiQuery } from './rq';

export interface ServerInfo {
    status: string;
    version: string;
    name: string;
    logoVersion: number | null;
}

const KEY = ['about'];

export function useBranding() {
    const { data } = useApiQuery<ServerInfo>(KEY, '/api/v1/about', { staleTime: Infinity });
    return {
        name: data?.name,
        logoVersion: data?.logoVersion ?? null,
        logoUrl: data && (data.logoVersion ? `/api/v1/logo?v=${data.logoVersion}` : '/api/v1/logo'),
    };
}

export function useUpdateBranding() {
    const queryClient = useQueryClient();
    return (patch: Partial<ServerInfo>) =>
        queryClient.setQueryData<ServerInfo>(KEY, (old) => (old ? { ...old, ...patch } : old));
}
