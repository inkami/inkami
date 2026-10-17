import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Search, SearchX } from 'lucide-react';
import type { MangaWithChapterCount } from '@inkami/shared/interfaces/MangaAttributes';
import { useApiQuery } from '@/hooks/rq';
import useDebounce from '@/hooks/useDebounce';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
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
    useDocumentTitle(
        debouncedQuery
            ? t('search:results_for_title', { query: debouncedQuery })
            : t('search:default_title')
    );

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

    return (
        <div className="flex flex-col gap-6">
            <h1 className="font-semibold text-2xl tracking-tight">
                {debouncedQuery
                    ? t('search:results_for_title', { query: debouncedQuery })
                    : t('search:default_title')}
            </h1>

            <div className="flex gap-2">
                <InputGroup className="flex-1">
                    <InputGroupInput
                        type="search"
                        value={query}
                        onChange={(e) => updateQuery(e.target.value)}
                        placeholder={t('search:search_placeholder')}
                        aria-label={t('search:search_placeholder')}
                        autoFocus
                    />
                    <InputGroupAddon>
                        <Search />
                    </InputGroupAddon>
                </InputGroup>
                <FilterPopover filters={filters} onChange={setFilters} />
                <SortMenu
                    sortBy={sortBy}
                    sortOrder={sortOrder}
                    onSortByChange={setSortBy}
                    onSortOrderChange={setSortOrder}
                    allowScore
                />
            </div>

            {isLoading ? (
                <LoadingState label={t('search:searching')} />
            ) : error ? (
                <ErrorState error={error} />
            ) : !data?.items.length ? (
                <EmptyState title={t('search:no_results')} icon={<SearchX />} />
            ) : (
                <div className={isFetching ? 'opacity-60 transition-opacity' : undefined}>
                    <MangaGrid mangas={data.items} />
                </div>
            )}
        </div>
    );
}
