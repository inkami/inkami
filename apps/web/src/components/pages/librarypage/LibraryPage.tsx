import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Bookmark, BookOpenText, Library, LibraryBig, SearchX } from 'lucide-react';
import type {
    ContentRating,
    MangaWithChapterCount,
} from '@inkami/shared/interfaces/MangaAttributes';
import type { ContinueReadingData } from '@inkami/shared/interfaces/ContinueReadingData';
import type { ReadingListMangaAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';
import { useApiInfiniteQuery, useApiQuery } from '@/hooks/rq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useCoverBlur } from '@/hooks/useCoverBlur';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Cover, CoverProgress } from '@/components/common/Cover';
import { Backdrop } from '@/components/common/Backdrop';
import { MangaGrid, mangaCoverUrl } from '@/components/common/MangaGrid';
import { Section } from '@/components/common/Section';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import {
    FilterPopover,
    SortMenu,
    type LibraryFilters,
    type SortOrder,
} from '@/components/common/LibraryControls';

function LibraryEmptyState() {
    const { t } = useTranslation(['main']);
    const { data: me } = useCurrentUser();
    const isAdmin = me?.role === 'admin';

    return (
        <EmptyState
            title={t('main:library_empty_title')}
            description={isAdmin ? t('main:library_empty_admin') : t('main:library_empty_user')}
            icon={<LibraryBig />}
        >
            {isAdmin && (
                <div className="flex flex-wrap justify-center gap-2">
                    <Button size="sm" render={<Link to="/dashboard/shelves" />}>
                        {t('main:manage_shelves')}
                    </Button>
                    <Button variant="outline" size="sm" render={<Link to="/dashboard/scans" />}>
                        {t('main:open_scans')}
                    </Button>
                </div>
            )}
        </EmptyState>
    );
}

function chapterProgress(chapter: ContinueReadingData) {
    const percent =
        chapter.total_pages > 0 ? (chapter.current_page / chapter.total_pages) * 100 : 0;
    const pageIndex = Math.max(0, Math.min(chapter.current_page - 1, chapter.total_pages - 1));
    return {
        percent,
        pageUrl: `/api/v1/chapters/${chapter.chapter_id}/images/${pageIndex}?allowExternal=false`,
        readerUrl: `/reader/${chapter.chapter_id}?startPage=${chapter.current_page || 0}`,
    };
}

function chapterLabel(chapter: ContinueReadingData, t: TFunction<['main']>) {
    return chapter.chapter_title
        ? chapter.chapter_title
        : chapter.chapter_number
          ? t('main:chapter_num', { count: chapter.chapter_number })
          : t('main:untitled_chapter');
}

function ContinueReading({ items }: { items: ContinueReadingData[] }) {
    const { t } = useTranslation(['main']);
    const shouldBlur = useCoverBlur();

    return (
        <ul className="-mx-4 -mt-3 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pt-3 pb-2 scrollbar-thin">
            {items.map((chapter) => {
                const { percent, pageUrl, readerUrl } = chapterProgress(chapter);
                return (
                    <li key={chapter.chapter_id} className="w-32 shrink-0 snap-start sm:w-36">
                        <Link
                            to={readerUrl}
                            className="group flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <Cover
                                src={pageUrl}
                                alt={t('main:chapter_cover', { chapter: chapter.chapter_number })}
                                blurred={shouldBlur(chapter.manga_content_rating)}
                            >
                                <CoverProgress value={percent} />
                            </Cover>
                            <div className="min-w-0 px-0.5">
                                <p
                                    className="truncate text-sm font-semibold"
                                    title={chapter.manga_title}
                                >
                                    {chapter.manga_title}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                    {chapterLabel(chapter, t)}
                                </p>
                            </div>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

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

interface BgItem {
    id: string;
    cover_version: number;
    content_rating?: ContentRating | null;
}

export default function LibraryPage() {
    const { t } = useTranslation(['main', 'common']);
    useDocumentTitle(undefined);

    const [filters, setFilters] = useState<LibraryFilters>({});
    const [sortBy, setSortBy] = useState('title');
    const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

    const library = useApiInfiniteQuery<MangaWithChapterCount>(
        ['mangas', { sortBy, sortOrder, ...filters }],
        '/api/v1/mangas'
    );
    const libraryItems = library.data?.pages.flatMap((page) => page.items) ?? [];
    const continueReading = useApiQuery<ContinueReadingData[]>(
        ['continueReading'],
        '/api/v1/reading/continueReading'
    );
    const readingList = useApiQuery<ReadingListMangaAttributes[]>(
        ['readingList'],
        '/api/v1/readinglists'
    );

    const continueReadingItems = continueReading.data ?? [];
    const hasFilters = Object.values(filters).some((v) => v !== undefined);

    const bgItem: BgItem | undefined =
        continueReadingItems.length > 0
            ? {
                  id: continueReadingItems[0].manga_id,
                  cover_version: continueReadingItems[0].manga_cover_version,
                  content_rating: continueReadingItems[0].manga_content_rating,
              }
            : libraryItems[0];

    return (
        <div className="relative isolate flex flex-col gap-12 pt-2 md:pt-6">
            {bgItem && (
                <Backdrop
                    src={mangaCoverUrl({
                        id: bgItem.id,
                        cover_version: bgItem.cover_version,
                    })}
                />
            )}

            {continueReadingItems.length > 0 && (
                <section className="flex flex-col gap-6">
                    <h2 className="flex items-center gap-2.5 font-semibold text-xl tracking-tight [&_svg]:size-5 [&_svg]:text-muted-foreground">
                        <BookOpenText />
                        {t('main:continue_reading_title')}
                    </h2>
                    <ContinueReading items={continueReadingItems} />
                </section>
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
                ) : library.error && !libraryItems.length ? (
                    <ErrorState error={library.error} />
                ) : !libraryItems.length ? (
                    hasFilters ? (
                        <EmptyState title={t('main:library_no_mangas_filter')} icon={<SearchX />}>
                            <Button variant="outline" size="sm" onClick={() => setFilters({})}>
                                {t('main:clear_filters')}
                            </Button>
                        </EmptyState>
                    ) : (
                        <LibraryEmptyState />
                    )
                ) : (
                    <>
                        <MangaGrid mangas={libraryItems} />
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
