import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Search, SearchX, X } from 'lucide-react';
import type { MangaWithChapterCount } from '@inkami/shared/interfaces/MangaAttributes';
import { useApiQuery } from '@/hooks/rq';
import useDebounce from '@/hooks/useDebounce';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { MangaGrid } from '@/components/common/MangaGrid';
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
    const debouncedQuery = useDebounce(query.trim(), 300);
    const title = debouncedQuery
        ? t('search:results_for_title', { query: debouncedQuery })
        : t('search:default_title');
    useDocumentTitle(title);

    const [filters, setFilters] = useState<LibraryFilters>({});
    const [sortBy, setSortBy] = useState('score');
    const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

    const { data, isLoading, isFetching, error } = useApiQuery<{ items: MangaWithChapterCount[] }>(
        ['searchMangas', { q: debouncedQuery, sortBy, sortOrder, ...filters }],
        '/api/v1/mangas/search',
        { placeholderData: (previous) => previous }
    );

    const updateQuery = (value: string) => {
        setQuery(value);
        setSearchParams(value.trim() ? { q: value.trim() } : {}, { replace: true });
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
                    <MangaGrid mangas={data.items} />
                </section>
            )}
        </div>
    );
}
