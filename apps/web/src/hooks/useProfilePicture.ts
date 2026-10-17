import { useQuery, useQueryClient } from '@tanstack/react-query';

const KEY = ['profilePictureVersion'];

export function useProfilePictureUrl(userId: number | undefined) {
    const { data: version = 0 } = useQuery({
        queryKey: KEY,
        queryFn: () => 0,
        staleTime: Infinity,
    });
    return userId == null ? undefined : `/api/v1/users/${userId}/profile-picture?v=${version}`;
}

export function useBumpProfilePicture() {
    const queryClient = useQueryClient();
    return () => queryClient.setQueryData<number>(KEY, Date.now());
}
