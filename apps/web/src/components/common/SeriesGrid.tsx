import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { SeriesWithBookCounts } from '@inkami/shared/interfaces/SeriesAttributes';
import { Cover } from '@/components/common/Cover';
import { useCoverBlur } from '@/hooks/useCoverBlur';
import { bookCountLabel } from '@/lib/bookLabel';

export function seriesCoverUrl(series: { id: string; cover_version: number }) {
    return `/api/v1/series/${series.id}/cover?v=${series.cover_version}`;
}

export function SeriesGrid({ seriesList }: { seriesList: SeriesWithBookCounts[] }) {
    const { t } = useTranslation(['main']);
    const shouldBlur = useCoverBlur();

    return (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {seriesList.map((series) => {
                const title = series.display_title || series.title;
                return (
                    <li key={series.id}>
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
                                    {series.bookCount > 0
                                        ? bookCountLabel(t, series, 'main')
                                        : t('main:no_chapters')}
                                </p>
                            </div>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
