import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Library, SearchX } from 'lucide-react';
import {
    LibrarySortAttributes,
    type SeriesWithBookCounts,
} from '@inkami/shared/interfaces/SeriesAttributes';
import { useApiInfiniteQuery } from '@/hooks/rq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Backdrop } from '@/components/common/Backdrop';
import { SeriesGrid, seriesCoverUrl } from '@/components/common/SeriesGrid';
import { Section } from '@/components/common/Section';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { LibraryEmptyState } from '@/components/common/LibraryEmptyState';
import {
    FilterPopover,
    SortMenu,
    type LibraryFilters,
    type SortOrder,
} from '@/components/common/LibraryControls';

function LoadMore({
    hasNextPage,
    isFetching,
    paused,
    onLoadMore,
}: {
    hasNextPage: boolean;
    isFetching: boolean;
    paused: boolean;
    onLoadMore: () => void;
}) {
    const { t } = useTranslation(['main']);
    const ref = useRef<HTMLDivElement>(null);
    const onLoadMoreRef = useRef(onLoadMore);
    onLoadMoreRef.current = onLoadMore;

    useEffect(() => {
        const el = ref.current;
        if (!el || !hasNextPage || isFetching || paused) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) onLoadMoreRef.current();
            },
            { rootMargin: '600px 0px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [hasNextPage, isFetching, paused]);

    if (!hasNextPage) return null;

    return (
        <div ref={ref} className="flex justify-center pt-8">
            {isFetching ? (
                <Spinner className="size-6 text-muted-foreground" />
            ) : (
                <Button variant="outline" size="sm" onClick={onLoadMore}>
                    {t('main:load_more')}
                </Button>
            )}
        </div>
    );
}

export default function LibraryPage() {
    const { t } = useTranslation(['main', 'common']);
    useDocumentTitle(t('main:library_title'));

    // Sorting lives in the URL so the home page can link to a sorted library.
    const [searchParams, setSearchParams] = useSearchParams();
    const sortParam = searchParams.get('sortBy');
    const sortBy =
        sortParam && (LibrarySortAttributes as readonly string[]).includes(sortParam)
            ? sortParam
            : 'title';
    const sortOrder: SortOrder = searchParams.get('sortOrder') === 'desc' ? 'desc' : 'asc';
    const setSort = (next: { sortBy?: string; sortOrder?: SortOrder }) =>
        setSearchParams(
            (prev) => {
                const params = new URLSearchParams(prev);
                if (next.sortBy) params.set('sortBy', next.sortBy);
                if (next.sortOrder) params.set('sortOrder', next.sortOrder);
                return params;
            },
            { replace: true }
        );

    const [filters, setFilters] = useState<LibraryFilters>({});

    const library = useApiInfiniteQuery<SeriesWithBookCounts>(
        ['series', { sortBy, sortOrder, ...filters }],
        '/api/v1/series'
    );
    const libraryItems = library.data?.pages.flatMap((page) => page.items) ?? [];
    const hasFilters = Object.values(filters).some((v) => v !== undefined);

    return (
        <div className="relative isolate flex flex-col gap-12 pt-2 md:pt-6">
            {libraryItems[0] && <Backdrop src={seriesCoverUrl(libraryItems[0])} />}

            <Section
                title={t('main:library_title')}
                icon={<Library />}
                actions={
                    <>
                        <FilterPopover filters={filters} onChange={setFilters} />
                        <SortMenu
                            sortBy={sortBy}
                            sortOrder={sortOrder}
                            onSortByChange={(value) => setSort({ sortBy: value })}
                            onSortOrderChange={(value) => setSort({ sortOrder: value })}
                            allowDateSorts
                        />
                    </>
                }
            >
                {library.isLoading ? (
                    <LoadingState label={t('main:loading_series')} />
                ) : library.error && !libraryItems.length ? (
                    <ErrorState error={library.error} />
                ) : !libraryItems.length ? (
                    hasFilters ? (
                        <EmptyState title={t('main:library_no_series_filter')} icon={<SearchX />}>
                            <Button variant="outline" size="sm" onClick={() => setFilters({})}>
                                {t('main:clear_filters')}
                            </Button>
                        </EmptyState>
                    ) : (
                        <LibraryEmptyState />
                    )
                ) : (
                    <>
                        <SeriesGrid seriesList={libraryItems} />
                        <LoadMore
                            hasNextPage={library.hasNextPage}
                            isFetching={library.isFetchingNextPage}
                            paused={library.isFetchNextPageError}
                            onLoadMore={() => void library.fetchNextPage()}
                        />
                    </>
                )}
            </Section>
        </div>
    );
}
