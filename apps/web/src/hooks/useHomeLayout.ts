import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { HomeLayout, HomeRow, HomeRowSetting } from '@inkami/shared/interfaces/HomeAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from './rq';

export const HOME_LAYOUT_KEY = ['homeLayout'];

export function useHomeLayout() {
    return useApiQuery<HomeLayout>(HOME_LAYOUT_KEY, '/api/v1/home/layout');
}

let saveQueue: Promise<unknown> = Promise.resolve();
let latestSave = 0;

export function useSaveHomeLayout() {
    const queryClient = useQueryClient();
    return (rows: HomeRow[]) => {
        const previous = queryClient.getQueryData<HomeLayout>(HOME_LAYOUT_KEY);
        queryClient.setQueryData<HomeLayout>(HOME_LAYOUT_KEY, { rows, editable: true });
        const save = ++latestSave;
        const settings: HomeRowSetting[] = rows.map(({ id, enabled, custom }) =>
            custom ? { id, enabled, custom } : { id, enabled }
        );

        const request = saveQueue.then(() =>
            api.put<HomeLayout>('/api/v1/home/layout', { rows: settings })
        );
        saveQueue = request.catch(() => undefined);
        return request.then(
            (saved) => {
                if (save === latestSave) queryClient.setQueryData(HOME_LAYOUT_KEY, saved);
            },
            (err: unknown) => {
                if (save === latestSave) queryClient.setQueryData(HOME_LAYOUT_KEY, previous);
                throw err;
            }
        );
    };
}

export function useHomeRowTitle() {
    const { t } = useTranslation(['main', 'common']);
    return (row: HomeRow) => {
        switch (row.kind) {
            case 'featured':
                return t('main:featured_title');
            case 'popular':
                return t('main:popular_title');
            case 'start_new':
                return t('main:start_new_title');
            case 'top_tags':
                return t('main:top_tags_title');
            case 'custom':
                return row.custom?.title ?? '';
            case 'continue_reading':
                return t('main:continue_reading_title');
            case 'reading_list':
                return t('main:reading_list_title');
            case 'new_for_you':
                return t('main:new_for_you_title');
            case 'recently_updated':
                return t('main:recently_updated_title');
            case 'recently_added':
                return t('main:recently_added_title');
            case 'type':
                return t(`common:series_type_${row.type}`);
            case 'shelf':
                return row.name ?? '';
            case 'discover':
                return t('main:discover_title');
        }
    };
}
