import { useQueryClient } from '@tanstack/react-query';
import type { ServerSettings } from '@inkami/shared/interfaces/ServerSettingsAttributes';
import { api } from '@/lib/api';
import { useApiMutation, useApiQuery } from './rq';
import { useCurrentUser } from './useCurrentUser';

const SETTINGS_KEY = ['settings'];

export function useSetupStatus() {
    const me = useCurrentUser();
    const isAdmin = me.data?.role === 'admin';

    const settings = useApiQuery<ServerSettings>(SETTINGS_KEY, '/api/v1/settings', {
        enabled: isAdmin,
        staleTime: 60_000,
    });

    return {
        isAdmin,
        loading: me.isLoading || (isAdmin && settings.isLoading),
        setupRequired: isAdmin && settings.data?.setupCompleted === false,
    };
}

export function useCompleteSetup() {
    const queryClient = useQueryClient();

    return useApiMutation(
        () => api.put('/api/v1/settings/setupCompleted', { value: true, type: 'boolean' }),
        {
            onSuccess: () => {
                queryClient.setQueryData<ServerSettings>(SETTINGS_KEY, (old) =>
                    old ? { ...old, setupCompleted: true } : old
                );
                void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
            },
        }
    );
}
