import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Bookmark, BookOpenText, ChevronRight, Clock, Sparkles } from 'lucide-react';
import type { SeriesWithBookCounts } from '@inkami/shared/interfaces/SeriesAttributes';
import type { ContinueReadingData } from '@inkami/shared/interfaces/ContinueReadingData';
import type { ReadingListSeriesAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';
import { useApiQuery, type Paginated } from '@/hooks/rq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCoverBlur } from '@/hooks/useCoverBlur';
import { bookLabel } from '@/lib/bookLabel';
import { Button } from '@/components/ui/button';
import { Cover, CoverProgress } from '@/components/common/Cover';
import { Backdrop } from '@/components/common/Backdrop';
import { ScrollRow, SeriesRow, seriesCoverUrl } from '@/components/common/SeriesGrid';
import { Section } from '@/components/common/Section';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { LibraryEmptyState } from '@/components/common/LibraryEmptyState';

const ROW_SIZE = 20;

function bookProgress(book: ContinueReadingData) {
    const pageIndex = Math.max(0, Math.min(book.page - 1, book.total_pages - 1));
    return {
        percent: book.progression * 100,
        pageUrl: `/api/v1/books/${book.book_id}/images/${pageIndex}?allowExternal=false`,
        readerUrl: `/reader/${book.book_id}?startPage=${book.page || 0}`,
    };
}

function ContinueReading({ items }: { items: ContinueReadingData[] }) {
    const { t } = useTranslation(['main', 'common']);
    const shouldBlur = useCoverBlur();

    return (
        <ScrollRow items={items} getKey={(book) => book.book_id}>
            {(book) => {
                const { percent, pageUrl, readerUrl } = bookProgress(book);
                const label = bookLabel(t, book);
                return (
                    <Link
                        to={readerUrl}
                        className="group flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <Cover
                            src={pageUrl}
                            alt={t('main:book_cover', { book: label })}
                            blurred={shouldBlur(book.series_content_rating)}
                        >
                            <CoverProgress value={percent} />
                        </Cover>
                        <div className="min-w-0 px-0.5">
                            <p className="truncate text-sm font-semibold" title={book.series_title}>
                                {book.series_title}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                                {book.book_title || label}
                            </p>
                        </div>
                    </Link>
                );
            }}
        </ScrollRow>
    );
}

function SeeAll({ to }: { to: string }) {
    const { t } = useTranslation(['main']);
    return (
        <Button variant="ghost" size="sm" className="rounded-full" render={<Link to={to} />}>
            {t('main:see_all')}
            <ChevronRight className="rtl:rotate-180" />
        </Button>
    );
}

function HomeRow({
    title,
    icon,
    seeAll,
    children,
}: {
    title: string;
    icon: ReactNode;
    seeAll?: string;
    children: ReactNode;
}) {
    return (
        <Section title={title} icon={icon} actions={seeAll && <SeeAll to={seeAll} />}>
            {children}
        </Section>
    );
}

function useSeriesRow(params: Record<string, string | boolean>) {
    return useApiQuery<Paginated<SeriesWithBookCounts>>(
        ['series', { ...params, limit: ROW_SIZE }],
        '/api/v1/series'
    );
}

export default function HomePage() {
    const { t } = useTranslation(['main', 'common']);
    useDocumentTitle(undefined);

    const continueReading = useApiQuery<ContinueReadingData[]>(
        ['continueReading'],
        '/api/v1/reading/continueReading'
    );
    const readingList = useApiQuery<ReadingListSeriesAttributes[]>(
        ['readingList'],
        '/api/v1/readinglists'
    );
    const recentlyAdded = useSeriesRow({ sortBy: 'created_at', sortOrder: 'desc' });
    const recentlyUpdated = useSeriesRow({
        sortBy: 'latest_book',
        sortOrder: 'desc',
        new_books: true,
    });

    const continueReadingItems = continueReading.data ?? [];
    const readingListItems = readingList.data ?? [];
    const recentlyAddedItems = recentlyAdded.data?.items ?? [];
    const recentlyUpdatedItems = recentlyUpdated.data?.items ?? [];

    if (recentlyAdded.isLoading) return <LoadingState label={t('main:loading_series')} />;
    if (recentlyAdded.error) return <ErrorState error={recentlyAdded.error} />;
    if (recentlyAdded.data?.total === 0) return <LibraryEmptyState />;

    const bgItem =
        continueReadingItems.length > 0
            ? {
                  id: continueReadingItems[0].series_id,
                  cover_version: continueReadingItems[0].series_cover_version,
              }
            : recentlyAddedItems[0];

    return (
        <div className="relative isolate flex flex-col gap-12 pt-2 md:pt-6">
            {bgItem && <Backdrop src={seriesCoverUrl(bgItem)} />}

            {continueReadingItems.length > 0 && (
                <HomeRow title={t('main:continue_reading_title')} icon={<BookOpenText />}>
                    <ContinueReading items={continueReadingItems} />
                </HomeRow>
            )}

            {readingListItems.length > 0 && (
                <HomeRow title={t('main:reading_list_title')} icon={<Bookmark />}>
                    <SeriesRow seriesList={readingListItems} />
                </HomeRow>
            )}

            {recentlyUpdatedItems.length > 0 && (
                <HomeRow
                    title={t('main:recently_updated_title')}
                    icon={<Clock />}
                    seeAll="/library?sortBy=latest_book&sortOrder=desc"
                >
                    <SeriesRow seriesList={recentlyUpdatedItems} />
                </HomeRow>
            )}

            <HomeRow
                title={t('main:recently_added_title')}
                icon={<Sparkles />}
                seeAll="/library?sortBy=created_at&sortOrder=desc"
            >
                <SeriesRow seriesList={recentlyAddedItems} />
            </HomeRow>
        </div>
    );
}
