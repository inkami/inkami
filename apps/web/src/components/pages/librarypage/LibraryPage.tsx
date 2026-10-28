import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Library, SearchX, X } from 'lucide-react';
import {
    LibrarySortAttributes,
    type SeriesWithBookCounts,
} from '@inkami/shared/interfaces/SeriesAttributes';
import { useApiInfiniteQuery } from '@/hooks/rq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useHomeLayout } from '@/hooks/useHomeLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Backdrop } from '@/components/common/Backdrop';
import { SeriesGrid, seriesCoverUrl } from '@/components/common/SeriesGrid';
import { Section } from '@/components/common/Section';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { LibraryEmptyState } from '@/components/common/LibraryEmptyState';
import { LoadMore } from '@/components/common/LoadMore';
import {
    FilterPopover,
    SortMenu,
    type LibraryFilters,
    type SortOrder,
} from '@/components/common/LibraryControls';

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

    const [filters, setFilters] = useState<LibraryFilters>(() => {
        const initial: LibraryFilters = {};
        for (const key of ['status', 'type', 'content_rating', 'language', 'author'] as const) {
            const value = searchParams.get(key);
            if (value) initial[key] = value;
        }
        return initial;
    });
    const shelfId = searchParams.get('shelf') ?? undefined;
    const tags = searchParams.get('tags') ?? undefined;
    const unread = searchParams.get('unread') === 'true' ? 'true' : undefined;
    const { data: homeLayout } = useHomeLayout();
    const shelfName = homeLayout?.rows.find((row) => row.id === `shelf:${shelfId}`)?.name;
    const clearParam = (key: string) =>
        setSearchParams(
            (prev) => {
                const params = new URLSearchParams(prev);
                params.delete(key);
                return params;
            },
            { replace: true }
        );
    const chips = [
        shelfId && { key: 'shelf', label: shelfName ?? t('main:shelf') },
        tags && { key: 'tags', label: tags.split(',').join(', ') },
        unread && { key: 'unread', label: t('main:unread_only') },
    ].filter((chip): chip is { key: string; label: string } => !!chip);

    const library = useApiInfiniteQuery<SeriesWithBookCounts>(
        ['series', { sortBy, sortOrder, shelf: shelfId, tags, unread, ...filters }],
        '/api/v1/series'
    );
    const libraryItems = library.data?.pages.flatMap((page) => page.items) ?? [];
    const hasFilters = chips.length > 0 || Object.values(filters).some((v) => v !== undefined);

    return (
        <div className="relative isolate flex flex-col gap-12 pt-2 md:pt-6">
            {libraryItems[0] && <Backdrop src={seriesCoverUrl(libraryItems[0])} />}

            <Section
                title={t('main:library_title')}
                icon={<Library />}
                actions={
                    <>
                        {chips.map((chip) => (
                            <Badge
                                key={chip.key}
                                variant="outline"
                                size="lg"
                                className="max-w-48 rounded-full"
                            >
                                <span className="truncate">{chip.label}</span>
                                <button
                                    type="button"
                                    onClick={() => clearParam(chip.key)}
                                    aria-label={t('main:clear_filters')}
                                    className="-me-1 rounded-full opacity-70 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    <X />
                                </button>
                            </Badge>
                        ))}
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
