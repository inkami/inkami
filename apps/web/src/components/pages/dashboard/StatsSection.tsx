import type { ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BookOpen, Files, HardDrive, Layers, RefreshCw, Tags } from 'lucide-react';
import type { StatsAttributes } from '@inkami/shared/interfaces/StatsAttributes';
import { ContentRatings } from '@inkami/shared/interfaces/SeriesAttributes';
import { BookKinds } from '@inkami/shared/interfaces/BookAttributes';
import type { TagColor } from '@inkami/shared/interfaces/TagAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { toastManager } from '@/components/ui/toast';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { SettingsCard, SettingsHeader } from '@/components/pages/settings/SettingsCard';

const KEY = ['stats'];

const TAG_DOT: Record<TagColor, string> = {
    normal: 'bg-muted-foreground',
    yellow: 'bg-warning',
    red: 'bg-destructive',
};

function useFormatters() {
    const { i18n } = useTranslation();
    const number = new Intl.NumberFormat(i18n.language);
    const percent = new Intl.NumberFormat(i18n.language, {
        style: 'percent',
        maximumFractionDigits: 1,
    });
    const bytes = (value: number) => {
        const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte', 'petabyte'];
        let i = 0;
        while (value >= 1024 && i < units.length - 1) {
            value /= 1024;
            i++;
        }
        return new Intl.NumberFormat(i18n.language, {
            style: 'unit',
            unit: units[i],
            unitDisplay: 'short',
            maximumFractionDigits: value < 10 && i > 0 ? 1 : 0,
        }).format(value);
    };
    return {
        number: (n: number) => number.format(n),
        percent: (n: number) => percent.format(n),
        bytes,
    };
}

function StatTile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
    return (
        <SettingsCard className="gap-2">
            <span className="flex items-center gap-2 text-muted-foreground text-sm [&_svg]:size-4">
                {icon}
                {label}
            </span>
            <span className="font-semibold text-3xl tabular-nums tracking-tight">{value}</span>
        </SettingsCard>
    );
}

function BarList({
    rows,
    total,
}: {
    rows: { key: string; label: ReactNode; value: number }[];
    total?: number;
}) {
    const { number, percent } = useFormatters();
    const sum = total ?? rows.reduce((acc, r) => acc + r.value, 0);

    return (
        <ul className="flex flex-col gap-3">
            {rows.map((row) => {
                const share = sum > 0 ? row.value / sum : 0;
                return (
                    <li
                        key={row.key}
                        className="group flex flex-col gap-1.5"
                        title={`${number(row.value)} (${percent(share)})`}
                    >
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="flex min-w-0 items-center gap-2 truncate">
                                {row.label}
                            </span>
                            <span className="shrink-0 tabular-nums">
                                {number(row.value)}
                                <span className="ms-2 text-muted-foreground text-xs">
                                    {percent(share)}
                                </span>
                            </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                                className={cn(
                                    'h-full rounded-full bg-primary transition-[width,opacity] group-hover:opacity-80',
                                    row.value > 0 && 'min-w-2'
                                )}
                                style={{ width: `${share * 100}%` }}
                            />
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

function StorageMeter({
    label,
    usedBytes,
    maxPossibleBytes,
    freeBytes,
    mangabakaBytes = 0,
}: {
    label: string;
    usedBytes: number;
    maxPossibleBytes: number;
    freeBytes: number;
    mangabakaBytes?: number;
}) {
    const { t } = useTranslation(['dashboard']);
    const { bytes, percent } = useFormatters();
    const total = Math.max(maxPossibleBytes, 1);
    const other = Math.max(0, maxPossibleBytes - freeBytes - usedBytes - mangabakaBytes);

    const segments = [
        {
            key: 'inkami',
            label: t('dashboard:storage_inkami'),
            value: usedBytes,
            className: 'bg-primary',
        },
        ...(mangabakaBytes > 0
            ? [
                  {
                      key: 'mangabaka',
                      label: t('dashboard:storage_mangabaka'),
                      value: mangabakaBytes,
                      className: 'bg-mangabaka',
                  },
              ]
            : []),
        {
            key: 'other',
            label: t('dashboard:storage_other'),
            value: other,
            className: 'bg-muted-foreground/40',
        },
    ];

    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">{label}</span>
                <span className="text-muted-foreground tabular-nums">
                    {t('dashboard:storage_free_of', {
                        free: bytes(freeBytes),
                        total: bytes(maxPossibleBytes),
                    })}
                </span>
            </div>
            <div
                className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted"
                role="meter"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={maxPossibleBytes}
                aria-valuenow={maxPossibleBytes - freeBytes}
            >
                {segments.map(
                    (s) =>
                        s.value > 0 && (
                            <div
                                key={s.key}
                                className={cn(
                                    'h-full min-w-1 first:rounded-s-full last:rounded-e-full',
                                    s.className
                                )}
                                style={{ width: `${(s.value / total) * 100}%` }}
                                title={`${s.label}: ${bytes(s.value)} (${percent(s.value / total)})`}
                            />
                        )
                )}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
                {segments.map((s) => (
                    <li key={s.key} className="flex items-center gap-1.5">
                        <span className={cn('size-2 rounded-full', s.className)} />
                        {s.label}
                        <span className="text-foreground tabular-nums">{bytes(s.value)}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function StatsSection() {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const { number } = useFormatters();
    const {
        data: stats,
        isLoading,
        isFetching,
        error,
    } = useApiQuery<StatsAttributes>(KEY, '/api/v1/stats');

    const refresh = useMutation({
        mutationFn: () => api.get<StatsAttributes>('/api/v1/stats?refresh=true'),
        onSuccess: (data) => queryClient.setQueryData(KEY, data),
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <SettingsHeader
                    title={t('dashboard:section_stats')}
                    description={t('dashboard:stats_description')}
                />
                {stats && (
                    <Button
                        variant="outline"
                        className="rounded-full"
                        loading={isFetching || refresh.isPending}
                        onClick={() => refresh.mutate()}
                    >
                        <RefreshCw />
                        {t('dashboard:refresh')}
                    </Button>
                )}
            </div>

            {isLoading ? (
                <LoadingState />
            ) : error || !stats ? (
                <ErrorState error={error ?? t('dashboard:error_loading_stats')} />
            ) : (
                <>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <StatTile
                            icon={<BookOpen />}
                            label={t('dashboard:total_series')}
                            value={number(stats.totalSeries)}
                        />
                        <StatTile
                            icon={<Layers />}
                            label={t('dashboard:total_books')}
                            value={number(stats.totalBooks)}
                        />
                        <StatTile
                            icon={<Files />}
                            label={t('dashboard:total_pages')}
                            value={number(stats.totalPages)}
                        />
                    </div>

                    <SettingsCard title={t('dashboard:storage')} icon={<HardDrive />}>
                        <div className="flex flex-col gap-6">
                            <StorageMeter
                                label={t('dashboard:library_storage')}
                                {...stats.fsStats.library}
                            />
                            <StorageMeter
                                label={t('dashboard:config_storage')}
                                {...stats.fsStats.config}
                            />
                        </div>
                    </SettingsCard>

                    <div className="grid items-start gap-6 xl:grid-cols-2">
                        <SettingsCard
                            title={t('dashboard:series_content_ratings')}
                            icon={<BookOpen />}
                        >
                            <BarList
                                rows={ContentRatings.map((rating) => ({
                                    key: rating,
                                    label: t(`common:content_rating_${rating}`),
                                    value: stats.seriesPerContentRating[rating] ?? 0,
                                }))}
                            />
                        </SettingsCard>
                        <SettingsCard title={t('dashboard:books_by_format')} icon={<Layers />}>
                            <BarList
                                rows={[
                                    { key: 'cbz', label: 'CBZ', value: stats.booksPerFormat.cbz },
                                    { key: 'cbr', label: 'CBR', value: stats.booksPerFormat.cbr },
                                    { key: 'cbt', label: 'CBT', value: stats.booksPerFormat.cbt },
                                    {
                                        key: 'folder',
                                        label: t('dashboard:folder'),
                                        value: stats.booksPerFormat.folder,
                                    },
                                ]}
                            />
                        </SettingsCard>
                        <SettingsCard title={t('dashboard:books_by_kind')} icon={<Layers />}>
                            <BarList
                                rows={BookKinds.map((kind) => ({
                                    key: kind,
                                    label: t(`common:book_kind_${kind}`),
                                    value: stats.booksPerKind[kind] ?? 0,
                                }))}
                            />
                        </SettingsCard>
                        <SettingsCard title={t('dashboard:top_tags')} icon={<Tags />}>
                            {stats.topTags.length === 0 ? (
                                <p className="text-muted-foreground text-sm">
                                    {t('dashboard:no_tags_yet')}
                                </p>
                            ) : (
                                <BarList
                                    total={stats.totalSeries}
                                    rows={stats.topTags.map((tag) => ({
                                        key: String(tag.id),
                                        label: (
                                            <>
                                                <span
                                                    className={cn(
                                                        'size-2 shrink-0 rounded-full',
                                                        TAG_DOT[tag.color]
                                                    )}
                                                />
                                                <span className="truncate">{tag.name}</span>
                                            </>
                                        ),
                                        value: tag.usageCount,
                                    }))}
                                />
                            )}
                        </SettingsCard>
                        <SettingsCard title={t('dashboard:tags_by_color')} icon={<Tags />}>
                            <BarList
                                rows={(['normal', 'yellow', 'red'] as TagColor[]).map((color) => ({
                                    key: color,
                                    label: (
                                        <>
                                            <span
                                                className={cn(
                                                    'size-2 shrink-0 rounded-full',
                                                    TAG_DOT[color]
                                                )}
                                            />
                                            {t(`common:color_${color}`)}
                                        </>
                                    ),
                                    value: stats.tagsPerColor[color] ?? 0,
                                }))}
                            />
                        </SettingsCard>
                    </div>
                </>
            )}
        </>
    );
}
