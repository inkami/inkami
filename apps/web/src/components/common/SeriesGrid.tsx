import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { SeriesWithBookCounts } from '@inkami/shared/interfaces/SeriesAttributes';
import { Cover } from '@/components/common/Cover';
import { useCoverBlur } from '@/hooks/useCoverBlur';
import { bookCountLabel } from '@/lib/bookLabel';

export function seriesCoverUrl(series: { id: string; cover_version: number }) {
    return `/api/v1/series/${series.id}/cover?v=${series.cover_version}`;
}

export function SeriesCard({
    series,
    subtitle,
}: {
    series: SeriesWithBookCounts;
    subtitle?: ReactNode;
}) {
    const { t } = useTranslation(['main']);
    const shouldBlur = useCoverBlur();
    const title = series.display_title || series.title;

    return (
        <Link
            to={`/series/${series.id}`}
            className="group flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            <Cover
                src={seriesCoverUrl(series)}
                alt={t('main:series_cover', { series: title })}
                blurred={shouldBlur(series.content_rating)}
            />
            <div className="min-w-0 px-0.5">
                <p className="truncate text-sm font-semibold" title={title}>
                    {title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                    {subtitle ??
                        (series.bookCount > 0
                            ? bookCountLabel(t, series, 'main')
                            : t('main:no_chapters'))}
                </p>
            </div>
        </Link>
    );
}

export function SeriesGrid({ seriesList }: { seriesList: SeriesWithBookCounts[] }) {
    return (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {seriesList.map((series) => (
                <li key={series.id}>
                    <SeriesCard series={series} />
                </li>
            ))}
        </ul>
    );
}

export function ScrollRow<T>({
    items,
    getKey,
    children,
}: {
    items: T[];
    getKey: (item: T) => string;
    children: (item: T) => ReactNode;
}) {
    return (
        <ul className="-mx-4 -mt-3 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pt-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((item) => (
                <li key={getKey(item)} className="w-32 shrink-0 snap-start sm:w-36">
                    {children(item)}
                </li>
            ))}
        </ul>
    );
}

export function SeriesRow<T extends SeriesWithBookCounts>({
    seriesList,
    subtitle,
}: {
    seriesList: T[];
    subtitle?: (series: T) => ReactNode;
}) {
    return (
        <ScrollRow items={seriesList} getKey={(series) => series.id}>
            {(series) => <SeriesCard series={series} subtitle={subtitle?.(series)} />}
        </ScrollRow>
    );
}
