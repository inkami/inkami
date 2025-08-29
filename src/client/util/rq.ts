import {
    useQuery,
    UseQueryOptions,
    useMutation,
    UseMutationOptions,
    QueryKey,
} from '@tanstack/react-query';
import { apiFetch } from '../auth/apiFetch';

export function useApiQuery<TData = unknown, TError = Error>(
    key: QueryKey,
    url: string,
    options?: Omit<UseQueryOptions<TData, TError>, 'queryKey' | 'queryFn'>
) {
    return useQuery<TData, TError>({
        queryKey: key,
        queryFn: () => apiFetch<TData>(url),
        retry: 2,
        ...options,
    });
}

export function useApiMutation<TData = unknown, TVariables = unknown, TError = Error>(
    makeRequest: (vars: TVariables) => Promise<TData>,
    options?: UseMutationOptions<TData, TError, TVariables>
) {
    return useMutation<TData, TError, TVariables>({
        mutationFn: makeRequest,
        ...options,
    });
}
