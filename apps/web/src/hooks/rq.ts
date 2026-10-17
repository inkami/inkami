// hooks/rq.ts
import {
    useQuery,
    type UseQueryOptions,
    useMutation,
    type UseMutationOptions,
    type QueryKey,
} from '@tanstack/react-query';
import { apiFetch } from '../auth/apiFetch';

type Serializable = string | number | boolean | null | undefined;
type Params = Record<string, Serializable>;

function toSearchParams(obj: Params = {}) {
    const sp = new URLSearchParams();
    Object.entries(obj).forEach(([k, v]) => {
        if (v === null || v === undefined) return;
        sp.set(k, String(v));
    });
    return sp.toString();
}

export function useApiQuery<TData = unknown, TError = Error>(
    key: QueryKey,
    pathOrUrl: string,
    options?: Omit<UseQueryOptions<TData, TError>, 'queryKey' | 'queryFn'> & {
        params?: Params;
        init?: RequestInit;
    }
) {
    return useQuery<TData, TError>({
        queryKey: key,
        queryFn: ({ queryKey }) => {
            const keyParams =
                Array.isArray(queryKey) && typeof queryKey[1] === 'object'
                    ? (queryKey[1] as Params)
                    : undefined;

            const mergedParams: Params = { ...(options?.params || {}), ...(keyParams || {}) };

            const hasParams = Object.keys(mergedParams).length > 0;
            const url = hasParams ? `${pathOrUrl}?${toSearchParams(mergedParams)}` : pathOrUrl;

            return apiFetch<TData>(url, options?.init);
        },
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
