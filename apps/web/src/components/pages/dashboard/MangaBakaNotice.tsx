import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert, CloudDownload, RotateCw } from 'lucide-react';
import type { MangaBakaStatus } from '@inkami/shared/interfaces/MangaBakaStatus';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { toastManager } from '@/components/ui/toast';

const KEY = ['mangabaka-status'];

export function MangaBakaNotice() {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const { data } = useApiQuery<MangaBakaStatus>(KEY, '/api/v1/metadata/mangabaka', {
        refetchInterval: (q) => (q.state.data?.downloading ? 1000 : false),
        staleTime: 0,
    });

    const download = useMutation({
        mutationFn: () => api.post<MangaBakaStatus>('/api/v1/metadata/mangabaka/download'),
        onSuccess: (status) => queryClient.setQueryData(KEY, status),
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    if (!data?.enabled || data.available) return null;

    if (data.downloading) {
        const percent = Math.round((data.progress ?? 0) * 100);
        return (
            <Alert variant="warning">
                <CloudDownload />
                <AlertTitle>{t('dashboard:mangabaka_downloading_title')}</AlertTitle>
                <AlertDescription>
                    {t('dashboard:mangabaka_downloading_description')}
                    <Progress
                        value={percent}
                        aria-label={t('dashboard:mangabaka_downloading_title')}
                    />
                    <div className="flex justify-between gap-3 text-xs tabular-nums">
                        <span>{data.phase && t(`dashboard:mangabaka_phase_${data.phase}`)}</span>
                        <span className="font-medium text-foreground">{percent}%</span>
                    </div>
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <Alert variant="error">
            <CircleAlert />
            <AlertTitle>{t('dashboard:mangabaka_missing_title')}</AlertTitle>
            <AlertDescription>
                {t('dashboard:mangabaka_missing_description')}
                {data.error && <span className="text-xs">{data.error}</span>}
            </AlertDescription>
            <AlertAction>
                <Button
                    size="sm"
                    variant="outline"
                    loading={download.isPending}
                    onClick={() => download.mutate()}
                >
                    <RotateCw />
                    {t('dashboard:mangabaka_download')}
                </Button>
            </AlertAction>
        </Alert>
    );
}
