import type { ContentRating } from '@inkami/shared/interfaces/SeriesAttributes';
import type { UserSettings } from '@inkami/shared/interfaces/UserSettingsAttributes';
import { useApiQuery } from '@/hooks/rq';

export function useCoverBlur() {
    const { data } = useApiQuery<UserSettings>(['usersettings'], '/api/v1/usersettings', {
        staleTime: Infinity,
    });
    const blurPornographic = data?.blurPornographicCovers ?? false;
    return (rating: ContentRating | null | undefined) =>
        blurPornographic && rating === 'pornographic';
}
