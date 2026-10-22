import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Search, SearchX, Tag, X } from 'lucide-react';
import type { SeriesWithBookCounts } from '@inkami/shared/interfaces/SeriesAttributes';
import { useApiQuery } from '@/hooks/rq';
import useDebounce from '@/hooks/useDebounce';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SeriesGrid } from '@/components/common/SeriesGrid';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import {
    FilterPopover,
    SortMenu,
    type LibraryFilters,
    type SortOrder,
} from '@/components/common/LibraryControls';

export default function SearchPage() {
    const { t } = useTranslation(['search', 'main']);
    const [searchParams, setSearchParams] = useSearchParams();
    const [query, setQuery] = useState(searchParams.get('q') ?? '');
    const tag = searchParams.get('tag') ?? undefined;
    const debouncedQuery = useDebounce(query.trim(), 300);
    const title = debouncedQuery
        ? t('search:results_for_title', { query: debouncedQuery })
        : t('search:default_title');
    useDocumentTitle(title);

    const [filters, setFilters] = useState<LibraryFilters>({});
    const [sortBy, setSortBy] = useState('score');
    const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

    const { data, isLoading, isFetching, error } = useApiQuery<{ items: SeriesWithBookCounts[] }>(
        ['searchSeries', { q: debouncedQuery, sortBy, sortOrder, tags: tag, ...filters }],
        '/api/v1/series/search',
        { placeholderData: (previous) => previous }
    );

    const updateParams = (q: string, tagName: string | undefined) => {
        const params: Record<string, string> = {};
        if (q) params.q = q;
        if (tagName) params.tag = tagName;
        setSearchParams(params, { replace: true });
    };

    const updateQuery = (value: string) => {
        setQuery(value);
        updateParams(value.trim(), tag);
    };

    const count = data?.items.length ?? 0;

    return (
        <div className="flex flex-col gap-10">
            <section className="relative isolate flex flex-col items-center gap-5 pt-4 text-center md:gap-6 md:pt-12">
                <div
                    aria-hidden
                    className="pointer-events-none absolute -top-[calc(env(safe-area-inset-top)+5.75rem)] left-1/2 -z-10 h-96 w-screen -translate-x-1/2 bg-[radial-gradient(ellipse_50%_60%_at_50%_0%,var(--color-primary)_0%,transparent_100%)] opacity-20 md:-top-[calc(env(safe-area-inset-top)+6.25rem)] dark:opacity-15"
                />
                <h1 className="max-w-3xl text-balance font-bold text-3xl tracking-tight sm:text-4xl md:text-5xl">
                    {title}
                </h1>

                <div className="group relative w-full max-w-2xl">
                    <Search
                        aria-hidden
                        className="pointer-events-none absolute inset-s-5 top-1/2 z-10 size-5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-foreground"
                    />
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => updateQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Escape' && updateQuery('')}
                        placeholder={t('search:search_placeholder_long')}
                        aria-label={t('search:search_placeholder')}
                        autoFocus
                        className="h-14 w-full rounded-full border bg-card/70 ps-13 pe-13 text-base shadow-lg shadow-black/5 outline-none backdrop-blur-xl transition-[box-shadow,border-color] placeholder:text-muted-foreground focus:border-ring focus:ring-4 focus:ring-ring/20 sm:h-16 sm:text-lg dark:shadow-black/30 [&::-webkit-search-cancel-button]:hidden"
                    />
                    {query && (
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            className="absolute inset-e-3 top-1/2 -translate-y-1/2 rounded-full text-muted-foreground"
                            onClick={() => updateQuery('')}
                            aria-label={t('search:clear_search')}
                        >
                            <X />
                        </Button>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                    {tag && (
                        <span className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-background/60 ps-3 pe-1 font-medium text-sm backdrop-blur-sm">
                            <Tag className="size-3.5 text-muted-foreground" />
                            {t('search:tag_filter', { tag })}
                            <Button
                                variant="ghost"
                                size="icon-xs"
                                className="rounded-full"
                                onClick={() => updateParams(query.trim(), undefined)}
                                aria-label={t('search:remove_tag_filter')}
                            >
                                <X />
                            </Button>
                        </span>
                    )}
                    <FilterPopover filters={filters} onChange={setFilters} />
                    <SortMenu
                        sortBy={sortBy}
                        sortOrder={sortOrder}
                        onSortByChange={setSortBy}
                        onSortOrderChange={setSortOrder}
                        allowScore
                    />
                </div>
            </section>

            {isLoading ? (
                <LoadingState label={t('search:searching')} />
            ) : error ? (
                <ErrorState error={error} />
            ) : !data?.items.length ? (
                <EmptyState title={t('search:no_results')} icon={<SearchX />} />
            ) : (
                <section
                    className={cn(
                        'flex flex-col gap-4 transition-opacity',
                        isFetching && 'opacity-60'
                    )}
                >
                    <p className="font-medium text-muted-foreground text-sm">
                        {t(count === 1 ? 'search:result_count' : 'search:result_count_plural', {
                            count,
                        })}
                    </p>
                    <SeriesGrid seriesList={data.items} />
                </section>
            )}
        </div>
    );
}
