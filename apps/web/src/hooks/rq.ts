// hooks/rq.ts
import {
    useQuery,
    useInfiniteQuery,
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

export interface Paginated<TItem> {
    items: TItem[];
    total: number;
    limit: number;
    offset: number;
}

export function useApiInfiniteQuery<TItem, TError = Error>(
    key: QueryKey,
    pathOrUrl: string,
    { pageSize = 50 }: { pageSize?: number } = {}
) {
    return useInfiniteQuery<Paginated<TItem>, TError>({
        queryKey: key,
        initialPageParam: 0,
        queryFn: ({ queryKey, pageParam }) => {
            const keyParams =
                Array.isArray(queryKey) && typeof queryKey[1] === 'object'
                    ? (queryKey[1] as Params)
                    : undefined;
            const params = toSearchParams({
                ...(keyParams || {}),
                limit: pageSize,
                offset: pageParam as number,
            });
            return apiFetch<Paginated<TItem>>(`${pathOrUrl}?${params}`);
        },
        getNextPageParam: (last) => {
            const next = last.offset + last.items.length;
            return last.items.length > 0 && next < last.total ? next : undefined;
        },
        retry: 2,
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
