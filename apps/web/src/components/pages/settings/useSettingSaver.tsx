import { useEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { Spinner } from '@/components/ui/spinner';

export type SaveState = 'saving' | 'saved' | 'error';

/**
 * Saves each setting on its own (`PUT {endpoint}/{key}`) as it changes, keeps the cached
 * settings under `queryKey` in sync and tracks how each save went.
 */
export function useSettingSaver<T extends object>(endpoint: string, queryKey: QueryKey) {
    type Key = keyof T & string;
    const queryClient = useQueryClient();
    const [states, setStates] = useState<Partial<Record<Key, SaveState>>>({});
    const [error, setError] = useState<string | null>(null);
    const timers = useRef<Partial<Record<Key, ReturnType<typeof setTimeout>>>>({});

    useEffect(
        () => () => Object.values(timers.current).forEach((t) => clearTimeout(t as never)),
        []
    );

    /** Resolves to whether the save succeeded. */
    const save = async <K extends Key>(key: K, value: T[K]): Promise<boolean> => {
        clearTimeout(timers.current[key]);
        setStates((s) => ({ ...s, [key]: 'saving' }));
        setError(null);
        try {
            await api.put(`${endpoint}/${key}`, { value });
            queryClient.setQueryData<T>(queryKey, (old) => (old ? { ...old, [key]: value } : old));
            setStates((s) => ({ ...s, [key]: 'saved' }));
            timers.current[key] = setTimeout(
                () => setStates((s) => ({ ...s, [key]: undefined })),
                1500
            );
            return true;
        } catch (err) {
            setStates((s) => ({ ...s, [key]: 'error' }));
            setError(err instanceof Error ? err.message : String(err));
            return false;
        }
    };

    return { save, states, error };
}

export function SaveIndicator({ state }: { state?: SaveState }) {
    const { t } = useTranslation(['common']);
    if (state === 'saving') return <Spinner className="size-3.5 text-muted-foreground" />;
    if (state === 'saved')
        return (
            <span className="inline-flex items-center gap-1 font-normal text-success-foreground text-xs">
                <Check className="size-3.5" />
                {t('common:saved')}
            </span>
        );
    if (state === 'error')
        return (
            <span className="font-normal text-destructive-foreground text-xs">
                {t('common:error')}
            </span>
        );
    return null;
}
