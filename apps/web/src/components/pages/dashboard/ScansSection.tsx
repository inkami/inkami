import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BookOpen, Info, LibraryBig, Play, Radar } from 'lucide-react';
import type { Job, JobStatus } from '@inkami/shared/interfaces/Jobs';
import type { MinimalSeriesAttributes } from '@inkami/shared/interfaces/SeriesAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Combobox,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
    ComboboxPopup,
} from '@/components/ui/combobox';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { toastManager } from '@/components/ui/toast';
import { SettingsCard, SettingsHeader } from '@/components/pages/settings/SettingsCard';
import { MangaBakaNotice } from './MangaBakaNotice';

const KEY = ['scan-jobs'];
const RUNNING: JobStatus[] = ['queued', 'running'];
const RECENT_LIMIT = 5;

const STATUS_VARIANT: Record<JobStatus, BadgeProps['variant']> = {
    queued: 'secondary',
    running: 'info',
    succeeded: 'success',
    failed: 'error',
    canceled: 'warning',
};

function jobTitle(job: Job, t: TFunction<['dashboard']>) {
    if (job.kind !== 'seriesScan') return t('dashboard:full_scan_library');
    return job.seriesTitle
        ? `${t('dashboard:series_scan')} · ${job.seriesTitle}`
        : t('dashboard:series_scan');
}

function jobCounters(job: Job, t: TFunction<['dashboard']>) {
    return [
        job.scannedSeries != null &&
            job.totalSeries != null &&
            t('dashboard:scanned_series_status', {
                scanned: job.scannedSeries,
                total: job.totalSeries,
            }),
        job.scannedBooks != null &&
            t('dashboard:scanned_books_status', { scanned: job.scannedBooks }),
        job.savedBooks != null &&
            job.totalBooks != null &&
            t('dashboard:saved_status', { saved: job.savedBooks, total: job.totalBooks }),
    ]
        .filter(Boolean)
        .map((s) => (s as string).replace(/^•\s*/, ''))
        .join(' · ');
}

export function ActiveJob({ job }: { job: Job }) {
    const { t } = useTranslation(['dashboard']);
    const percent = Math.round(Math.max(0, Math.min(1, job.progress ?? 0)) * 100);
    const counters = jobCounters(job, t);

    return (
        <li className="flex flex-col gap-3 rounded-2xl border bg-background/60 p-4">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-medium">{jobTitle(job, t)}</span>
                    <span className="flex items-center gap-1.5 text-muted-foreground text-sm">
                        <Spinner className="size-3.5" />
                        {t(`dashboard:phase_${job.phase}`)}
                    </span>
                </div>
                <Badge variant={STATUS_VARIANT[job.status]}>
                    {t(`dashboard:jobstatus_${job.status}`)}
                </Badge>
            </div>
            <Progress value={percent} aria-label={jobTitle(job, t)} />
            <div className="flex justify-between gap-3 text-muted-foreground text-xs tabular-nums">
                <span className="truncate">{counters}</span>
                <span className="font-medium text-foreground">{percent}%</span>
            </div>
        </li>
    );
}

function RecentJob({ job }: { job: Job }) {
    const { t, i18n } = useTranslation(['dashboard', 'common']);
    const finished = job.finishedAt ?? job.updatedAt;

    return (
        <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
            <div className="flex items-center justify-between gap-3">
                <span className="truncate font-medium text-sm">{jobTitle(job, t)}</span>
                <Badge variant={STATUS_VARIANT[job.status]}>
                    {t(`dashboard:jobstatus_${job.status}`)}
                </Badge>
            </div>
            <span className="text-muted-foreground text-xs">
                {new Date(finished).toLocaleString(i18n.resolvedLanguage, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                })}
            </span>
            {job.status === 'failed' && job.error && (
                <p className="text-destructive-foreground text-xs">
                    {t('common:error')}: {job.error}
                </p>
            )}
        </li>
    );
}

export function ScansSection() {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [series, setSeries] = useState<MinimalSeriesAttributes | null>(null);

    const seriesList = useApiQuery<MinimalSeriesAttributes[]>(
        ['series', 'minimal'],
        '/api/v1/series?minimal=true'
    );

    const { data: jobs, error: jobsError } = useApiQuery<Job[]>(KEY, '/api/v1/scans/jobs', {
        refetchInterval: (q) =>
            (q.state.data as Job[] | undefined)?.some((j) => RUNNING.includes(j.status))
                ? 1200
                : false,
        staleTime: 0,
    });

    const { active, recent } = useMemo(() => {
        const list = [...(jobs ?? [])].sort((a, b) => b.createdAt - a.createdAt);
        return {
            active: list.filter((j) => RUNNING.includes(j.status)),
            recent: list.filter((j) => !RUNNING.includes(j.status)).slice(0, RECENT_LIMIT),
        };
    }, [jobs]);
    const running = active.length > 0;

    const onStartError = (err: Error) =>
        toastManager.add({ type: 'error', title: t('common:error'), description: err.message });
    const onStarted = () => queryClient.invalidateQueries({ queryKey: KEY });

    const fullScan = useMutation({
        mutationFn: () => api.post('/api/v1/scans/fullscan'),
        onSuccess: onStarted,
        onError: onStartError,
    });
    const seriesScan = useMutation({
        mutationFn: (id: string) => api.post(`/api/v1/scans/series/${id}`),
        onSuccess: onStarted,
        onError: onStartError,
    });

    return (
        <>
            <SettingsHeader
                title={t('dashboard:scan_management')}
                description={t('dashboard:only_one_scan_short')}
            />

            <MangaBakaNotice />

            <div className="grid gap-6 lg:grid-cols-2">
                <SettingsCard
                    icon={<LibraryBig />}
                    title={t('dashboard:full_scan_library')}
                    description={t('dashboard:full_scan_library_description')}
                >
                    <Button
                        className="mt-auto rounded-full sm:self-start"
                        disabled={running}
                        loading={fullScan.isPending}
                        onClick={() => fullScan.mutate()}
                    >
                        <Play />
                        {t('dashboard:start_full_scan')}
                    </Button>
                </SettingsCard>

                <SettingsCard
                    icon={<BookOpen />}
                    title={t('dashboard:series_scan')}
                    description={t('dashboard:series_scan_description')}
                >
                    <div className="mt-auto flex flex-col gap-2 sm:flex-row">
                        <Combobox
                            items={seriesList.data ?? []}
                            value={series}
                            onValueChange={(v) => setSeries(v as MinimalSeriesAttributes | null)}
                            itemToStringLabel={(m: MinimalSeriesAttributes) => m.title}
                            isItemEqualToValue={(a: MinimalSeriesAttributes, b) => a.id === b.id}
                        >
                            <ComboboxInput
                                className="min-w-0 flex-1"
                                placeholder={
                                    seriesList.isLoading
                                        ? t('dashboard:loading_series')
                                        : seriesList.error
                                          ? t('dashboard:error_loading_series')
                                          : t('dashboard:select_series')
                                }
                                disabled={!seriesList.data}
                                showClear
                            />
                            <ComboboxPopup>
                                <ComboboxEmpty>{t('dashboard:no_series_found')}</ComboboxEmpty>
                                <ComboboxList>
                                    {(item: MinimalSeriesAttributes) => (
                                        <ComboboxItem key={item.id} value={item}>
                                            {item.title}
                                        </ComboboxItem>
                                    )}
                                </ComboboxList>
                            </ComboboxPopup>
                        </Combobox>
                        <Button
                            className="rounded-full"
                            disabled={running || !series}
                            loading={seriesScan.isPending}
                            onClick={() => series && seriesScan.mutate(series.id)}
                        >
                            <Play />
                            {t('dashboard:scan_series')}
                        </Button>
                    </div>
                </SettingsCard>
            </div>

            <SettingsCard icon={<Radar />} title={t('dashboard:active_scans')}>
                {active.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                        {t('dashboard:no_active_scans')}
                    </p>
                ) : (
                    <ul className="flex flex-col gap-3">
                        {active.map((job) => (
                            <ActiveJob key={job.id} job={job} />
                        ))}
                    </ul>
                )}
            </SettingsCard>

            <SettingsCard title={t('dashboard:recent_scans')}>
                {recent.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                        {t('dashboard:no_recent_scans')}
                    </p>
                ) : (
                    <ul className="divide-y">
                        {recent.map((job) => (
                            <RecentJob key={job.id} job={job} />
                        ))}
                    </ul>
                )}
            </SettingsCard>

            {jobsError && (
                <p className="flex items-center gap-2 text-destructive-foreground text-sm">
                    <Info className="size-4" />
                    {jobsError.message}
                </p>
            )}
        </>
    );
}
