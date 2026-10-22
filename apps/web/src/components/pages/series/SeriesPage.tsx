import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import ISO6391 from 'iso-639-1';
import {
    Bookmark,
    BookmarkCheck,
    BookOpenText,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    EllipsisVertical,
    Pen,
    Play,
    Plus,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import type {
    ContentRating,
    SeriesDetails,
    SeriesStatus,
} from '@inkami/shared/interfaces/SeriesAttributes';
import type {
    BookAttributesWithProgress,
    BookPage,
} from '@inkami/shared/interfaces/BookAttributes';
import type { NextBookToRead } from '@inkami/shared/interfaces/NextBook';
import type { ReadingListSeriesAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { bookCountLabel, bookLabel } from '@/lib/bookLabel';
import { useApiQuery } from '@/hooks/rq';
import { useCoverBlur } from '@/hooks/useCoverBlur';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu';
import { toastManager } from '@/components/ui/toast';
import { Backdrop } from '@/components/common/Backdrop';
import { Cover } from '@/components/common/Cover';
import { seriesCoverUrl } from '@/components/common/SeriesGrid';
import { Section } from '@/components/common/Section';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { BookCard } from './BookCard';
import { ConfirmDeleteDialog } from './ConfirmDialog';
import { EditSeriesDialog } from './EditSeriesDialog';

const PAGE_SIZE = 50;
const TAG_ORDER = { red: 0, yellow: 1, normal: 2 } as const;

const RATING_CLASS: Record<ContentRating, string> = {
    safe: 'bg-rating-safe',
    suggestive: 'bg-rating-suggestive',
    erotica: 'bg-rating-erotica',
    pornographic: 'bg-rating-pornographic',
};
const STATUS_CLASS: Record<Exclude<SeriesStatus, 'unknown'>, string> = {
    ongoing: 'bg-success',
    completed: 'bg-info',
    hiatus: 'bg-warning',
    cancelled: 'bg-destructive',
    upcoming: 'bg-muted-foreground',
};

function DotPill({ dot, children }: { dot: string; children: ReactNode }) {
    return (
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full border bg-background/60 px-2.5 font-medium text-xs backdrop-blur-sm">
            <span className={cn('size-1.5 rounded-full', dot)} aria-hidden />
            {children}
        </span>
    );
}

function Description({ text }: { text: string }) {
    const { t } = useTranslation(['series']);
    const ref = useRef<HTMLParagraphElement>(null);
    const [expanded, setExpanded] = useState(false);
    const [overflows, setOverflows] = useState(false);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
        check();
        const observer = new ResizeObserver(check);
        observer.observe(el);
        return () => observer.disconnect();
    }, [text]);

    return (
        <div className="flex flex-col items-start gap-1.5">
            <p
                ref={ref}
                className={cn(
                    'whitespace-pre-line text-pretty text-foreground/80 leading-relaxed',
                    !expanded && 'line-clamp-4',
                    !expanded && overflows && 'mask-b-from-40% mask-b-to-100%'
                )}
            >
                {text}
            </p>
            {(overflows || expanded) && (
                <button
                    type="button"
                    onClick={() => setExpanded((e) => !e)}
                    className="inline-flex items-center gap-1 rounded-md font-medium text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                    {expanded ? t('series:show_less') : t('series:show_more')}
                    <ChevronDown
                        className={cn('size-4 transition-transform', expanded && 'rotate-180')}
                    />
                </button>
            )}
        </div>
    );
}

function MetaLine({ series }: { series: SeriesDetails }) {
    const { t, i18n } = useTranslation(['series', 'reader']);

    const items: string[] = [];
    if (series.language) items.push(ISO6391.getName(series.language) || series.language);
    items.push(bookCountLabel(t, series, 'series'));
    if (series.reading_direction) items.push(t(`reader:${series.reading_direction}_long`));
    if (series.created_at)
        items.push(
            t('series:added_on', {
                date: new Intl.DateTimeFormat(i18n.language, {
                    month: 'short',
                    year: 'numeric',
                }).format(new Date(series.created_at)),
            })
        );

    return (
        <p className="flex flex-wrap justify-center gap-x-2 text-muted-foreground text-sm md:justify-start">
            {items.map((item, i) => (
                <span key={item} className="inline-flex items-center gap-2">
                    {i > 0 && <span aria-hidden>·</span>}
                    {item}
                </span>
            ))}
        </p>
    );
}

function ReadProgress({
    read,
    total,
    countVolumes,
}: {
    read: number;
    total: number;
    /** Count in volumes instead of chapters. */
    countVolumes: boolean;
}) {
    const { t } = useTranslation(['series']);
    if (total <= 0 || read <= 0) return null;

    return (
        <div className="flex w-full max-w-xs flex-col gap-1.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(100, (read / total) * 100)}%` }}
                />
            </div>
            <span className="text-muted-foreground text-xs tabular-nums">
                {t(countVolumes ? 'series:volumes_read' : 'series:chapters_read', { read, total })}
            </span>
        </div>
    );
}

function SeriesHeader({ series }: { series: SeriesDetails }) {
    const { t } = useTranslation(['series', 'common']);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data: user } = useCurrentUser();
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [coverRevealed, setCoverRevealed] = useState(false);
    const coverBlurred = useCoverBlur()(series.content_rating) && !coverRevealed;

    const { data: next } = useApiQuery<NextBookToRead>(
        ['nextBook', series.id],
        `/api/v1/reading/next/${series.id}`,
        { retry: false }
    );
    const { data: readingList } = useApiQuery<ReadingListSeriesAttributes[]>(
        ['readingList'],
        '/api/v1/readinglists'
    );
    const onList = readingList?.some((m) => m.id === series.id) ?? false;

    const toggleList = useMutation({
        mutationFn: () =>
            onList
                ? api.delete(`/api/v1/readinglists/${series.id}`)
                : api.post(`/api/v1/readinglists/${series.id}`),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['readingList'] }),
    });
    const deleteSeries = useMutation({
        mutationFn: (removeFiles: boolean) =>
            api.delete(`/api/v1/series/${series.id}?removeFiles=${removeFiles}`),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['series'] });
            navigate('/', { replace: true });
        },
        onError: (err: Error) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const tags = [...series.Tags].sort((a, b) => TAG_ORDER[a.color] - TAG_ORDER[b.color]);
    const title = series.display_title || series.title;
    const started = next && (next.readBooks > 0 || next.page > 0);
    const coverUrl = seriesCoverUrl(series);
    const byline = [...new Set([series.author, series.artist].filter(Boolean))].join(' · ');

    return (
        <div className="flex flex-col gap-10">
            <section className="relative isolate flex flex-col items-center gap-6 pt-2 md:flex-row md:items-end md:gap-10 md:pt-10">
                <Backdrop src={coverUrl} />

                {coverBlurred ? (
                    <button
                        type="button"
                        onClick={() => setCoverRevealed(true)}
                        className="w-44 shrink-0 cursor-pointer rounded-[0.5rem] outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-52 md:w-60"
                        aria-label={t('series:reveal_cover')}
                        title={t('series:reveal_cover')}
                    >
                        <Cover src={coverUrl} alt={title} blurred />
                    </button>
                ) : (
                    <Cover src={coverUrl} alt={title} className="w-44 shrink-0 sm:w-52 md:w-60" />
                )}

                <div className="flex min-w-0 flex-1 flex-col items-center gap-5 text-center md:items-start md:text-start">
                    <div className="flex flex-col items-center gap-3 md:items-start">
                        {(series.type || series.status || series.content_rating || series.nsfw) && (
                            <div className="flex flex-wrap justify-center gap-1.5 md:justify-start">
                                {series.type && (
                                    <Badge variant="secondary" className="h-6 rounded-full px-2.5">
                                        {t(`common:series_type_${series.type}`)}
                                    </Badge>
                                )}
                                {series.status && series.status !== 'unknown' && (
                                    <DotPill dot={STATUS_CLASS[series.status]}>
                                        {t(`common:status_${series.status}`)}
                                    </DotPill>
                                )}
                                {series.content_rating && (
                                    <DotPill dot={RATING_CLASS[series.content_rating]}>
                                        {t(`common:content_rating_${series.content_rating}`)}
                                    </DotPill>
                                )}
                                {series.nsfw && (
                                    <Badge
                                        variant="destructive"
                                        className="h-6 rounded-full px-2.5"
                                    >
                                        <TriangleAlert />
                                        {t('series:nsfw')}
                                    </Badge>
                                )}
                            </div>
                        )}
                        <h1 className="text-balance font-bold text-3xl tracking-tight sm:text-4xl lg:text-5xl">
                            {title}
                        </h1>
                        {series.alt_title && (
                            <p className="text-balance text-lg text-muted-foreground">
                                {series.alt_title}
                            </p>
                        )}
                        {byline && <p className="font-medium text-sm">{byline}</p>}
                        <MetaLine series={series} />
                    </div>

                    {next && (
                        <ReadProgress
                            read={next.readBooks}
                            total={next.totalBooks}
                            countVolumes={series.chapterCount === 0 && series.volumeCount > 0}
                        />
                    )}

                    <div className="flex w-full flex-wrap items-center justify-center gap-2 md:justify-start">
                        {next?.nextBookId && (
                            <Button
                                size="lg"
                                className="h-auto min-h-11 rounded-full ps-4 pe-6 max-sm:flex-1"
                                render={
                                    <Link
                                        to={`/reader/${next.nextBookId}?startPage=${next.page || 0}&from=series`}
                                    />
                                }
                            >
                                <Play className="fill-current" />
                                <span className="flex flex-col items-start py-1 leading-tight">
                                    <span>
                                        {started
                                            ? t('series:continue_reading')
                                            : t('series:start_reading')}
                                    </span>
                                    {started && (
                                        <span className="font-normal text-xs opacity-80">
                                            {t('series:resume_position', {
                                                book:
                                                    next.title || bookLabel(t, nextLabelBook(next)),
                                                page: Math.max(next.page, 1),
                                            })}
                                        </span>
                                    )}
                                </span>
                            </Button>
                        )}
                        <Button
                            variant="outline"
                            size="lg"
                            className="min-h-11 rounded-full bg-background/60 backdrop-blur-sm"
                            loading={toggleList.isPending}
                            onClick={() => toggleList.mutate()}
                            aria-pressed={onList}
                        >
                            {onList ? <BookmarkCheck className="text-primary" /> : <Bookmark />}
                            {onList
                                ? t('series:remove_from_reading_list')
                                : t('series:add_to_reading_list')}
                        </Button>
                        {user?.role === 'admin' && (
                            <Menu>
                                <MenuTrigger
                                    render={
                                        <Button
                                            variant="outline"
                                            size="icon-lg"
                                            className="size-11 rounded-full bg-background/60 backdrop-blur-sm"
                                            aria-label={t('series:edit_metadata')}
                                        />
                                    }
                                >
                                    <EllipsisVertical />
                                </MenuTrigger>
                                <MenuPopup align="end">
                                    <MenuItem onClick={() => setEditOpen(true)}>
                                        <Pen />
                                        {t('series:edit_metadata')}
                                    </MenuItem>
                                    <MenuItem
                                        variant="destructive"
                                        onClick={() => setDeleteOpen(true)}
                                    >
                                        <Trash2 />
                                        {t('series:delete_series')}
                                    </MenuItem>
                                </MenuPopup>
                            </Menu>
                        )}
                    </div>
                </div>
            </section>

            {series.description || tags.length > 0 ? (
                <div className="flex max-w-4xl flex-col gap-5">
                    {series.description && <Description text={series.description} />}
                    {tags.length > 0 && (
                        <ul className="flex flex-wrap gap-1.5">
                            {tags.map((tag) => (
                                <li key={tag.id}>
                                    <Link
                                        to={`/search?tag=${encodeURIComponent(tag.name)}`}
                                        className={cn(
                                            'inline-flex rounded-full px-3 py-1 font-medium text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                                            tag.color === 'red'
                                                ? 'bg-destructive/10 text-destructive-foreground hover:bg-destructive/20'
                                                : tag.color === 'yellow'
                                                  ? 'bg-warning/12 text-warning-foreground hover:bg-warning/24'
                                                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/70'
                                        )}
                                    >
                                        {tag.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ) : (
                user?.role === 'admin' && (
                    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-col gap-0.5">
                            <p className="font-medium text-sm">{t('series:no_metadata_title')}</p>
                            <p className="text-muted-foreground text-sm">
                                {t('series:no_metadata_description')}
                            </p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                            <Plus />
                            {t('series:edit_metadata')}
                        </Button>
                    </div>
                )
            )}

            {user?.role === 'admin' && (
                <>
                    <EditSeriesDialog series={series} open={editOpen} onOpenChange={setEditOpen} />
                    <ConfirmDeleteDialog
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        title={t('series:delete_series')}
                        description={t('series:delete_series_description')}
                        fileOptionLabel={t('series:delete_local_files_when_deleting_series')}
                        onConfirm={(removeFiles) => deleteSeries.mutate(removeFiles)}
                    />
                </>
            )}
        </div>
    );
}

/** Splits books, already in reading order, into a group per volume and one for loose chapters. */
function groupBooks(t: TFunction<['series', 'common']>, books: BookAttributesWithProgress[]) {
    const groups: { label: string; items: BookAttributesWithProgress[] }[] = [];
    for (const book of books) {
        const label =
            book.volume_number != null
                ? t('series:volume', { volume: book.volume_number })
                : book.kind === 'chapter'
                  ? t('series:standalone_chapters')
                  : t('series:specials');
        const last = groups.at(-1);
        if (last?.label === label) last.items.push(book);
        else groups.push({ label, items: [book] });
    }

    // Headers only help when there's more than one group and the groups hold more than one book.
    const useful = groups.length > 1 && groups.some((g) => g.items.length > 1);
    return useful ? groups : [{ label: '', items: books }];
}

function nextLabelBook(next: NextBookToRead) {
    return {
        kind: next.kind,
        volume_number: next.volumeNumber,
        chapter_start: next.chapterStart,
        chapter_end: next.chapterEnd,
    };
}

function Books({ series, blurCovers }: { series: SeriesDetails; blurCovers: boolean }) {
    const { t } = useTranslation(['series', 'common']);
    const [page, setPage] = useState(0);
    const seriesId = series.id;

    const pageParams = { offset: page * PAGE_SIZE, limit: PAGE_SIZE };
    const { data, isLoading, error, isFetching } = useApiQuery<BookPage>(
        ['seriesBooks', seriesId, pageParams],
        `/api/v1/series/${seriesId}/books`,
        { params: pageParams, placeholderData: (previous) => previous }
    );

    const { data: next } = useApiQuery<NextBookToRead>(
        ['nextBook', seriesId],
        `/api/v1/reading/next/${seriesId}`,
        { retry: false }
    );

    const total = data?.total ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const books = data?.items ?? [];
    const groups = groupBooks(t, books);

    const pager = pageCount > 1 && (
        <div className="flex items-center rounded-full border bg-background p-0.5 text-sm">
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Previous page"
            >
                <ChevronLeft />
            </Button>
            <span className="min-w-12 text-center tabular-nums">
                {page + 1} / {pageCount}
            </span>
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full"
                disabled={page + 1 >= pageCount}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Next page"
            >
                <ChevronRight />
            </Button>
        </div>
    );

    return (
        <Section
            title={bookCountLabel(t, series, 'series')}
            icon={<BookOpenText />}
            actions={pager}
        >
            {isLoading ? (
                <LoadingState label={t('series:loading_chapters')} />
            ) : error ? (
                <ErrorState error={error} />
            ) : books.length === 0 ? (
                <EmptyState title={t('series:no_chapters')} icon={<BookOpenText />} />
            ) : (
                <div
                    className={cn(
                        'flex flex-col gap-10 transition-opacity',
                        isFetching && 'opacity-60'
                    )}
                >
                    {groups.map((group) => (
                        <div key={group.label} className="flex flex-col gap-4">
                            {group.label && (
                                <div className="flex items-center gap-3">
                                    <h3 className="font-semibold text-muted-foreground text-sm">
                                        {group.label}
                                    </h3>
                                    <div className="h-px flex-1 bg-border" />
                                </div>
                            )}
                            <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
                                {group.items.map((book) => (
                                    <BookCard
                                        key={book.id}
                                        book={book}
                                        upNext={book.id === next?.nextBookId}
                                        blurred={blurCovers}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                    {pager && <div className="flex justify-end">{pager}</div>}
                </div>
            )}
        </Section>
    );
}

export default function SeriesPage() {
    const { t } = useTranslation(['series']);
    const { seriesid = '' } = useParams<{ seriesid: string }>();
    const {
        data: series,
        isLoading,
        error,
    } = useApiQuery<SeriesDetails>(['series', seriesid], `/api/v1/series/${seriesid}`);
    const shouldBlur = useCoverBlur();
    useDocumentTitle(series ? series.display_title || series.title : undefined);

    if (isLoading) return <LoadingState label={t('series:loading_details')} />;
    if (error || !series) return <ErrorState error={error ?? 'Not found'} />;

    return (
        <div className="flex flex-col gap-12">
            <SeriesHeader series={series} />
            <Books series={series} blurCovers={shouldBlur(series.content_rating)} />
        </div>
    );
}
