import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
    BellDot,
    Bookmark,
    BookOpenText,
    ChevronLeft,
    ChevronRight,
    Clock,
    Compass,
    Flame,
    LayoutList,
    LibraryBig,
    Settings2,
    Shapes,
    Sparkles,
    Star,
    Tag,
    Telescope,
} from 'lucide-react';
import type {
    DiscoverPage,
    HomeRow as HomeRowConfig,
    HomeRowData,
    HomeRowGroups,
    HomeRowKind,
} from '@inkami/shared/interfaces/HomeAttributes';
import type { SeriesWithBookCounts } from '@inkami/shared/interfaces/SeriesAttributes';
import type { ContinueReadingData } from '@inkami/shared/interfaces/ContinueReadingData';
import type { ReadingListSeriesAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';
import { apiFetch } from '@/auth/apiFetch';
import { useApiQuery, type Paginated } from '@/hooks/rq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useHomeLayout, useHomeRowTitle } from '@/hooks/useHomeLayout';
import { useCoverBlur } from '@/hooks/useCoverBlur';
import { bookLabel } from '@/lib/bookLabel';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Cover, CoverProgress } from '@/components/common/Cover';
import { Backdrop } from '@/components/common/Backdrop';
import { ScrollRow, SeriesRow, seriesCoverUrl } from '@/components/common/SeriesGrid';
import { Section } from '@/components/common/Section';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { LibraryEmptyState } from '@/components/common/LibraryEmptyState';
import { LoadMore } from '@/components/common/LoadMore';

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
    title: ReactNode;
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

const ROW_ICONS: Record<HomeRowKind, ReactNode> = {
    featured: <Star />,
    continue_reading: <BookOpenText />,
    reading_list: <Bookmark />,
    new_for_you: <BellDot />,
    recently_updated: <Clock />,
    popular: <Flame />,
    recently_added: <Sparkles />,
    start_new: <Telescope />,
    top_tags: <Tag />,
    type: <Shapes />,
    shelf: <LibraryBig />,
    custom: <LayoutList />,
    discover: <Compass />,
};

function libraryLink(row: HomeRowConfig) {
    return row.library ? `/library?${new URLSearchParams(row.library)}` : undefined;
}

function ContinueReadingRow({ row }: { row: HomeRowConfig }) {
    const rowTitle = useHomeRowTitle();
    const { data } = useApiQuery<ContinueReadingData[]>(
        ['continueReading'],
        '/api/v1/reading/continueReading'
    );
    if (!data?.length) return null;
    return (
        <HomeRow title={rowTitle(row)} icon={ROW_ICONS[row.kind]}>
            <ContinueReading items={data} />
        </HomeRow>
    );
}

function ReadingListRow({ row }: { row: HomeRowConfig }) {
    const rowTitle = useHomeRowTitle();
    const { data } = useApiQuery<ReadingListSeriesAttributes[]>(
        ['readingList'],
        '/api/v1/readinglists'
    );
    if (!data?.length) return null;
    return (
        <HomeRow title={rowTitle(row)} icon={ROW_ICONS[row.kind]}>
            <SeriesRow seriesList={data} />
        </HomeRow>
    );
}

function SeriesHomeRow({ row }: { row: HomeRowConfig }) {
    const { t } = useTranslation(['main']);
    const rowTitle = useHomeRowTitle();
    const { data } = useApiQuery<HomeRowData>(
        ['series', 'home', row.id],
        `/api/v1/home/rows/${encodeURIComponent(row.id)}`,
        { refetchOnWindowFocus: false }
    );
    if (!data?.items.length) return null;
    return (
        <HomeRow title={rowTitle(row)} icon={ROW_ICONS[row.kind]} seeAll={libraryLink(row)}>
            <SeriesRow
                seriesList={data.items}
                subtitle={
                    row.kind === 'new_for_you'
                        ? (series) => t('main:new_book_count', { count: series.newBookCount })
                        : undefined
                }
            />
        </HomeRow>
    );
}

const AUTOSCROLL_MS = 7000;

function FeaturedBanner({ hero = false, fallback }: { hero?: boolean; fallback?: ReactNode }) {
    const { t } = useTranslation(['main']);
    const shouldBlur = useCoverBlur();
    const [index, setIndex] = useState(0);
    const { data } = useApiQuery<HomeRowData>(
        ['series', 'home', 'featured'],
        '/api/v1/home/rows/featured',
        {
            refetchOnWindowFocus: false,
        }
    );
    const items = data?.items ?? [];
    const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        if (items.length < 2 || paused || reduceMotion) return;
        const timer = setTimeout(() => {
            if (!document.hidden) setIndex((i) => (i + 1) % items.length);
        }, AUTOSCROLL_MS);
        return () => clearTimeout(timer);
    }, [index, items.length, paused, reduceMotion]);

    if (!items.length) return fallback ?? null;

    const series = items[index % items.length];
    const title = series.display_title || series.title;
    const byline = [...new Set([series.author, series.artist].filter(Boolean))].join(' · ');
    const step = (by: number) => setIndex((i) => (i + by + items.length) % items.length);

    return (
        <section
            aria-label={t('main:featured_title')}
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            // Keyboard focus only; a click on the arrows shouldn't stop it for good.
            onFocus={(e) => e.target.matches(':focus-visible') && setPaused(true)}
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
            }}
            className={cn(
                !hero &&
                    'relative isolate overflow-hidden rounded-3xl border bg-card/60 shadow-lg shadow-black/5'
            )}
        >
            {/* Every cover stays mounted so switching crossfades instead of popping. */}
            {items.map((item, i) => {
                const visible = i === index % items.length;
                return hero ? (
                    <Backdrop
                        key={item.id}
                        src={seriesCoverUrl(item)}
                        className={cn(
                            'transition-opacity duration-700',
                            visible ? 'opacity-100' : 'opacity-0'
                        )}
                    />
                ) : (
                    <img
                        key={item.id}
                        src={seriesCoverUrl(item)}
                        alt=""
                        aria-hidden
                        className={cn(
                            '-z-10 absolute inset-0 size-full scale-110 object-cover blur-2xl transition-opacity duration-700',
                            visible ? 'opacity-30' : 'opacity-0'
                        )}
                    />
                );
            })}
            <div
                key={series.id}
                className={cn(
                    'flex gap-5 motion-safe:animate-featured-in sm:gap-8',
                    hero ? 'md:items-end' : 'p-5 sm:p-8'
                )}
            >
                <Link
                    to={`/series/${series.id}`}
                    className={cn(
                        'group w-28 shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        hero ? 'sm:w-44 md:w-52' : 'sm:w-40'
                    )}
                >
                    <Cover
                        src={seriesCoverUrl(series)}
                        alt={t('main:series_cover', { series: title })}
                        blurred={shouldBlur(series.content_rating)}
                    />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="flex items-center gap-1.5 font-medium text-muted-foreground text-xs uppercase tracking-wide [&_svg]:size-3.5">
                        <Star />
                        {t('main:featured_title')}
                    </span>
                    <h2
                        className={cn(
                            'line-clamp-2 font-bold tracking-tight',
                            hero ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-3xl'
                        )}
                    >
                        {title}
                    </h2>
                    {byline && <p className="truncate text-muted-foreground text-sm">{byline}</p>}
                    <p className="line-clamp-3 text-pretty text-muted-foreground text-sm max-sm:hidden sm:line-clamp-4">
                        {series.description}
                    </p>
                    <div className="mt-auto flex items-center gap-2 pt-2">
                        <Button
                            size="sm"
                            className="rounded-full"
                            render={<Link to={`/series/${series.id}`} />}
                        >
                            {t('main:view_series')}
                        </Button>
                        {items.length > 1 && (
                            <div className="ms-auto flex items-center gap-1">
                                <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    className="rounded-full"
                                    onClick={() => step(-1)}
                                    aria-label={t('main:previous')}
                                >
                                    <ChevronLeft className="rtl:rotate-180" />
                                </Button>
                                <span className="whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                                    {(index % items.length) + 1} / {items.length}
                                </span>
                                <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    className="rounded-full"
                                    onClick={() => step(1)}
                                    aria-label={t('main:next')}
                                >
                                    <ChevronRight className="rtl:rotate-180" />
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}

function TopTagRows() {
    const { data } = useApiQuery<HomeRowGroups>(
        ['series', 'home', 'top_tags'],
        '/api/v1/home/rows/top_tags',
        {
            refetchOnWindowFocus: false,
        }
    );
    return (
        <>
            {data?.groups
                .filter((group) => group.items.length > 0)
                .map((group) => (
                    <HomeRow
                        key={group.id}
                        title={group.title}
                        icon={ROW_ICONS.top_tags}
                        seeAll={`/library?${new URLSearchParams(group.library)}`}
                    >
                        <SeriesRow seriesList={group.items} />
                    </HomeRow>
                ))}
        </>
    );
}

function DiscoverFeed() {
    const { t } = useTranslation(['main']);
    const discover = useInfiniteQuery<DiscoverPage>({
        queryKey: ['series', 'home', 'discover'],
        initialPageParam: 0,
        queryFn: ({ pageParam }) =>
            apiFetch<DiscoverPage>(`/api/v1/home/discover?offset=${pageParam as number}`),
        getNextPageParam: (last) => last.nextOffset ?? undefined,
    });
    const groups = discover.data?.pages.flatMap((page) => page.items) ?? [];

    return (
        <>
            {groups.map((group) => (
                <HomeRow
                    key={group.source.id}
                    icon={ROW_ICONS.discover}
                    title={t('main:because_you_read', {
                        title: group.source.display_title || group.source.title,
                    })}
                >
                    <SeriesRow seriesList={group.series} />
                </HomeRow>
            ))}
            <LoadMore
                hasNextPage={discover.hasNextPage}
                isFetching={discover.isFetching}
                paused={discover.isFetchNextPageError}
                onLoadMore={() => void discover.fetchNextPage()}
            />
        </>
    );
}

function HomeRowView({
    row,
    hero,
    fallback,
}: {
    row: HomeRowConfig;
    hero?: boolean;
    fallback?: ReactNode;
}) {
    switch (row.kind) {
        case 'continue_reading':
            return <ContinueReadingRow row={row} />;
        case 'reading_list':
            return <ReadingListRow row={row} />;
        case 'discover':
            return <DiscoverFeed />;
        case 'featured':
            return <FeaturedBanner hero={hero} fallback={fallback} />;
        case 'top_tags':
            return <TopTagRows />;
        default:
            return <SeriesHomeRow row={row} />;
    }
}

export default function HomePage() {
    const { t } = useTranslation(['main', 'common']);
    useDocumentTitle(undefined);

    const layout = useHomeLayout();

    const library = useApiQuery<Paginated<SeriesWithBookCounts>>(
        ['series', { sortBy: 'created_at', sortOrder: 'desc', limit: 1 }],
        '/api/v1/series'
    );
    const continueReading = useApiQuery<ContinueReadingData[]>(
        ['continueReading'],
        '/api/v1/reading/continueReading'
    );

    if (layout.isLoading || library.isLoading) {
        return <LoadingState label={t('main:loading_series')} />;
    }
    if (layout.error || library.error) return <ErrorState error={layout.error ?? library.error} />;
    if (library.data?.total === 0) return <LibraryEmptyState />;

    const latestRead = continueReading.data?.[0];
    const bgItem = latestRead
        ? { id: latestRead.series_id, cover_version: latestRead.series_cover_version }
        : library.data?.items[0];
    const rows = layout.data?.rows.filter((row) => row.enabled) ?? [];
    const backdrop = bgItem && <Backdrop src={seriesCoverUrl(bgItem)} />;
    const featuredHero = rows[0]?.kind === 'featured';

    return (
        <div className="relative isolate flex flex-col gap-12 pt-2 md:pt-6">
            {!featuredHero && backdrop}

            {rows.map((row, i) => (
                <HomeRowView
                    key={row.id}
                    row={row}
                    hero={featuredHero && i === 0}
                    fallback={featuredHero && i === 0 ? backdrop : undefined}
                />
            ))}

            {layout.data?.editable && (
                <div className="flex justify-center">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="rounded-full text-muted-foreground"
                        render={<Link to="/dashboard/home" />}
                    >
                        <Settings2 />
                        {t('main:customize_home')}
                    </Button>
                </div>
            )}
        </div>
    );
}
