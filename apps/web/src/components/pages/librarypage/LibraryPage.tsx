import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Bookmark, BookOpenText, Library, LibraryBig, SearchX } from 'lucide-react';
import type { MangaWithChapterCount } from '@inkami/shared/interfaces/MangaAttributes';
import type { ContinueReadingData } from '@inkami/shared/interfaces/ContinueReadingData';
import type { ReadingListMangaAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';
import { useApiQuery } from '@/hooks/rq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/button';
import { Cover, CoverProgress } from '@/components/common/Cover';
import { MangaGrid } from '@/components/common/MangaGrid';
import { Section } from '@/components/common/Section';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import {
    FilterPopover,
    SortMenu,
    type LibraryFilters,
    type SortOrder,
} from '@/components/common/LibraryControls';

function ContinueReading({ items }: { items: ContinueReadingData[] }) {
    const { t } = useTranslation(['main']);

    return (
        <ul className="-mx-4 -mt-3 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pt-3 pb-2 scrollbar-thin">
            {items.map((chapter) => {
                const progress =
                    chapter.total_pages > 0
                        ? (chapter.current_page / chapter.total_pages) * 100
                        : 0;
                const pageIndex = Math.max(
                    0,
                    Math.min(chapter.current_page - 1, chapter.total_pages - 1)
                );
                return (
                    <li key={chapter.chapter_id} className="w-32 shrink-0 snap-start sm:w-36">
                        <Link
                            to={`/reader/${chapter.chapter_id}?startPage=${chapter.current_page || 0}`}
                            className="group flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <Cover
                                src={`/api/v1/chapters/${chapter.chapter_id}/images/${pageIndex}?allowExternal=false`}
                                alt={t('main:chapter_cover', { chapter: chapter.chapter_number })}
                                className=""
                            >
                                <CoverProgress value={progress} />
                            </Cover>
                            <div className="min-w-0 px-0.5">
                                <p className="truncate text-sm font-semibold">
                                    {chapter.chapter_title || t('main:untitled_chapter')}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                    {chapter.chapter_number
                                        ? t('main:chapter_num', { count: chapter.chapter_number })
                                        : t('main:no_chapter_num')}
                                </p>
                            </div>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

export default function LibraryPage() {
    const { t } = useTranslation(['main', 'common']);
    useDocumentTitle(undefined);

    const [filters, setFilters] = useState<LibraryFilters>({});
    const [sortBy, setSortBy] = useState('title');
    const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

    const library = useApiQuery<{ items: MangaWithChapterCount[] }>(
        ['mangas', { sortBy, sortOrder, ...filters }],
        '/api/v1/mangas'
    );
    const continueReading = useApiQuery<ContinueReadingData[]>(
        ['continueReading'],
        '/api/v1/reading/continueReading'
    );
    const readingList = useApiQuery<ReadingListMangaAttributes[]>(
        ['readingList'],
        '/api/v1/readinglists'
    );

    const hasFilters = Object.values(filters).some((v) => v !== undefined);

    return (
        <div className="flex flex-col gap-10">
            {continueReading.data && continueReading.data.length > 0 && (
                <Section title={t('main:continue_reading_title')} icon={<BookOpenText />}>
                    <ContinueReading items={continueReading.data} />
                </Section>
            )}

            {readingList.data && readingList.data.length > 0 && (
                <Section title={t('main:reading_list_title')} icon={<Bookmark />}>
                    <MangaGrid mangas={readingList.data} />
                </Section>
            )}

            <Section
                title={t('main:library_title')}
                icon={<Library />}
                actions={
                    <>
                        <FilterPopover filters={filters} onChange={setFilters} />
                        <SortMenu
                            sortBy={sortBy}
                            sortOrder={sortOrder}
                            onSortByChange={setSortBy}
                            onSortOrderChange={setSortOrder}
                        />
                    </>
                }
            >
                {library.isLoading ? (
                    <LoadingState label={t('main:loading_mangas')} />
                ) : library.error ? (
                    <ErrorState error={library.error} />
                ) : !library.data?.items.length ? (
                    hasFilters ? (
                        <EmptyState title={t('main:library_no_mangas_filter')} icon={<SearchX />}>
                            <Button variant="outline" size="sm" onClick={() => setFilters({})}>
                                {t('main:clear_filters')}
                            </Button>
                        </EmptyState>
                    ) : (
                        <EmptyState title={t('main:library_no_mangas')} icon={<LibraryBig />} />
                    )
                ) : (
                    <MangaGrid mangas={library.data.items} />
                )}
            </Section>
        </div>
    );
}
