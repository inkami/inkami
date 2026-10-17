import { useQuery } from '@tanstack/react-query';
import { type UserRole } from '@inkami/shared/interfaces/UserAttributes';
import { apiFetch } from '../auth/apiFetch';

export type CurrentUser = {
    id: number;
    username: string;
    role: UserRole;
};

async function fetchMe(): Promise<CurrentUser> {
    const data = await apiFetch<any>('/api/v1/users/me');

    return {
        id: data.id,
        username: data.username || 'User',
        role: data.role === 'admin' ? 'admin' : ('user' as UserRole),
    };
}

export const useCurrentUser = () => {
    return useQuery({
        queryKey: ['me'],
        queryFn: fetchMe,
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 minutes cache
    });
};
