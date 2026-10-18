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
    MangaDetails,
    MangaStatus,
} from '@inkami/shared/interfaces/MangaAttributes';
import type { ChapterPage } from '@inkami/shared/interfaces/ChapterAttributes';
import type { NextChapterToRead } from '@inkami/shared/interfaces/ReadingStateAttributes';
import type { ReadingListMangaAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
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
import { mangaCoverUrl } from '@/components/common/MangaGrid';
import { Section } from '@/components/common/Section';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { ChapterCard } from './ChapterCard';
import { ConfirmDeleteDialog } from './ConfirmDialog';
import { EditMangaDialog } from './EditMangaDialog';

const PAGE_SIZE = 50;
const TAG_ORDER = { red: 0, yellow: 1, normal: 2 } as const;

const RATING_CLASS: Record<ContentRating, string> = {
    safe: 'bg-rating-safe',
    suggestive: 'bg-rating-suggestive',
    erotica: 'bg-rating-erotica',
    pornographic: 'bg-rating-pornographic',
};
const STATUS_CLASS: Record<Exclude<MangaStatus, 'unknown'>, string> = {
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
    const { t } = useTranslation(['manga']);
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
                    {expanded ? t('manga:show_less') : t('manga:show_more')}
                    <ChevronDown
                        className={cn('size-4 transition-transform', expanded && 'rotate-180')}
                    />
                </button>
            )}
        </div>
    );
}

/** "5 Chapters", or "5 Volumes" when every file is a whole volume. */
function unitCount(t: TFunction<['manga']>, count: number, volumesOnly: boolean) {
    const key = volumesOnly ? 'manga:volume_count' : 'manga:chapter_count';
    return t(count === 1 ? key : `${key}_plural`, { count });
}

function MetaLine({ manga }: { manga: MangaDetails }) {
    const { t, i18n } = useTranslation(['manga', 'reader']);

    const items: string[] = [];
    if (manga.language) items.push(ISO6391.getName(manga.language) || manga.language);
    items.push(unitCount(t, manga.chapterCount, manga.volumesOnly));
    if (manga.volumeCount > 0 && !manga.volumesOnly)
        items.push(
            t(manga.volumeCount === 1 ? 'manga:volume_count' : 'manga:volume_count_plural', {
                count: manga.volumeCount,
            })
        );
    if (manga.reading_direction) items.push(t(`reader:${manga.reading_direction}_long`));
    if (manga.created_at)
        items.push(
            t('manga:added_on', {
                date: new Intl.DateTimeFormat(i18n.language, {
                    month: 'short',
                    year: 'numeric',
                }).format(new Date(manga.created_at)),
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
    volumesOnly,
}: {
    read: number;
    total: number;
    volumesOnly: boolean;
}) {
    const { t } = useTranslation(['manga']);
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
                {t(volumesOnly ? 'manga:volumes_read' : 'manga:chapters_read', { read, total })}
            </span>
        </div>
    );
}

function MangaHeader({ manga }: { manga: MangaDetails }) {
    const { t } = useTranslation(['manga', 'common']);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data: user } = useCurrentUser();
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [coverRevealed, setCoverRevealed] = useState(false);
    const coverBlurred = useCoverBlur()(manga.content_rating) && !coverRevealed;

    const { data: next } = useApiQuery<NextChapterToRead>(
        ['nextChapterToRead', manga.id],
        `/api/v1/reading/nextChapter/${manga.id}`,
        { retry: false }
    );
    const { data: readingList } = useApiQuery<ReadingListMangaAttributes[]>(
        ['readingList'],
        '/api/v1/readinglists'
    );
    const onList = readingList?.some((m) => m.id === manga.id) ?? false;

    const toggleList = useMutation({
        mutationFn: () =>
            onList
                ? api.delete(`/api/v1/readinglists/${manga.id}`)
                : api.post(`/api/v1/readinglists/${manga.id}`),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['readingList'] }),
    });
    const deleteManga = useMutation({
        mutationFn: (removeFiles: boolean) =>
            api.delete(`/api/v1/mangas/${manga.id}?removeFiles=${removeFiles}`),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['mangas'] });
            navigate('/', { replace: true });
        },
        onError: (err: Error) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const tags = [...manga.Tags].sort((a, b) => TAG_ORDER[a.color] - TAG_ORDER[b.color]);
    const title = manga.display_title || manga.title;
    const started = next && (next.chapterNumber > 1 || next.currentPage > 0);
    const coverUrl = mangaCoverUrl(manga);
    const byline = [...new Set([manga.author, manga.artist].filter(Boolean))].join(' · ');

    return (
        <div className="flex flex-col gap-10">
            <section className="relative isolate flex flex-col items-center gap-6 pt-2 md:flex-row md:items-end md:gap-10 md:pt-10">
                <Backdrop src={coverUrl} />

                {coverBlurred ? (
                    <button
                        type="button"
                        onClick={() => setCoverRevealed(true)}
                        className="w-44 shrink-0 cursor-pointer rounded-[0.5rem] outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-52 md:w-60"
                        aria-label={t('manga:reveal_cover')}
                        title={t('manga:reveal_cover')}
                    >
                        <Cover src={coverUrl} alt={title} blurred />
                    </button>
                ) : (
                    <Cover src={coverUrl} alt={title} className="w-44 shrink-0 sm:w-52 md:w-60" />
                )}

                <div className="flex min-w-0 flex-1 flex-col items-center gap-5 text-center md:items-start md:text-start">
                    <div className="flex flex-col items-center gap-3 md:items-start">
                        {(manga.status || manga.content_rating || manga.nsfw) && (
                            <div className="flex flex-wrap justify-center gap-1.5 md:justify-start">
                                {manga.status && manga.status !== 'unknown' && (
                                    <DotPill dot={STATUS_CLASS[manga.status]}>
                                        {t(`common:status_${manga.status}`)}
                                    </DotPill>
                                )}
                                {manga.content_rating && (
                                    <DotPill dot={RATING_CLASS[manga.content_rating]}>
                                        {t(`common:content_rating_${manga.content_rating}`)}
                                    </DotPill>
                                )}
                                {manga.nsfw && (
                                    <Badge
                                        variant="destructive"
                                        className="h-6 rounded-full px-2.5"
                                    >
                                        <TriangleAlert />
                                        {t('manga:nsfw')}
                                    </Badge>
                                )}
                            </div>
                        )}
                        <h1 className="text-balance font-bold text-3xl tracking-tight sm:text-4xl lg:text-5xl">
                            {title}
                        </h1>
                        {manga.alt_title && (
                            <p className="text-balance text-lg text-muted-foreground">
                                {manga.alt_title}
                            </p>
                        )}
                        {byline && <p className="font-medium text-sm">{byline}</p>}
                        <MetaLine manga={manga} />
                    </div>

                    {next && (
                        <ReadProgress
                            read={next.readChapters}
                            total={next.totalChapters}
                            volumesOnly={manga.volumesOnly}
                        />
                    )}

                    <div className="flex w-full flex-wrap items-center justify-center gap-2 md:justify-start">
                        {next?.nextChapterId && (
                            <Button
                                size="lg"
                                className="h-auto min-h-11 rounded-full ps-4 pe-6 max-sm:flex-1"
                                render={
                                    <Link
                                        to={`/reader/${next.nextChapterId}?startPage=${next.currentPage || 0}&from=manga`}
                                    />
                                }
                            >
                                <Play className="fill-current" />
                                <span className="flex flex-col items-start py-1 leading-tight">
                                    <span>
                                        {started
                                            ? t('manga:continue_reading')
                                            : t('manga:start_reading')}
                                    </span>
                                    {started && (
                                        <span className="font-normal text-xs opacity-80">
                                            {t('manga:resume_position', {
                                                num: next.chapterNumber,
                                                page: Math.max(next.currentPage, 1),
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
                                ? t('manga:remove_from_reading_list')
                                : t('manga:add_to_reading_list')}
                        </Button>
                        {user?.role === 'admin' && (
                            <Menu>
                                <MenuTrigger
                                    render={
                                        <Button
                                            variant="outline"
                                            size="icon-lg"
                                            className="size-11 rounded-full bg-background/60 backdrop-blur-sm"
                                            aria-label={t('manga:edit_metadata')}
                                        />
                                    }
                                >
                                    <EllipsisVertical />
                                </MenuTrigger>
                                <MenuPopup align="end">
                                    <MenuItem onClick={() => setEditOpen(true)}>
                                        <Pen />
                                        {t('manga:edit_metadata')}
                                    </MenuItem>
                                    <MenuItem
                                        variant="destructive"
                                        onClick={() => setDeleteOpen(true)}
                                    >
                                        <Trash2 />
                                        {t('manga:delete_manga')}
                                    </MenuItem>
                                </MenuPopup>
                            </Menu>
                        )}
                    </div>
                </div>
            </section>

            {manga.description || tags.length > 0 ? (
                <div className="flex max-w-4xl flex-col gap-5">
                    {manga.description && <Description text={manga.description} />}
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
                            <p className="font-medium text-sm">{t('manga:no_metadata_title')}</p>
                            <p className="text-muted-foreground text-sm">
                                {t('manga:no_metadata_description')}
                            </p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                            <Plus />
                            {t('manga:edit_metadata')}
                        </Button>
                    </div>
                )
            )}

            {user?.role === 'admin' && (
                <>
                    <EditMangaDialog manga={manga} open={editOpen} onOpenChange={setEditOpen} />
                    <ConfirmDeleteDialog
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        title={t('manga:delete_manga')}
                        description={t('manga:delete_manga_description')}
                        fileOptionLabel={t('manga:delete_local_files_when_deleting_manga')}
                        onConfirm={(removeFiles) => deleteManga.mutate(removeFiles)}
                    />
                </>
            )}
        </div>
    );
}

function Chapters({
    mangaId,
    volumesOnly,
    blurCovers,
}: {
    mangaId: string;
    volumesOnly: boolean;
    blurCovers: boolean;
}) {
    const { t } = useTranslation(['manga', 'common']);
    const [page, setPage] = useState(0);

    const pageParams = { offset: page * PAGE_SIZE, limit: PAGE_SIZE };
    const { data, isLoading, error, isFetching } = useApiQuery<ChapterPage>(
        ['mangaChapters', mangaId, pageParams],
        `/api/v1/mangas/${mangaId}/chapters`,
        { params: pageParams, placeholderData: (previous) => previous }
    );

    const { data: next } = useApiQuery<NextChapterToRead>(
        ['nextChapterToRead', mangaId],
        `/api/v1/reading/nextChapter/${mangaId}`,
        { retry: false }
    );

    const total = data?.total ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const chapters = data?.items ?? [];

    const volumes = [
        ...new Set(chapters.map((c) => c.volume_number).filter((v): v is number => v != null)),
    ].sort((a, b) => a - b);
    const volumeChapters = (v: number) => chapters.filter((c) => c.volume_number === v);
    const groupVolumes = volumes.length > 1 && volumes.some((v) => volumeChapters(v).length > 1);

    const groups: { label: string; items: typeof chapters }[] = groupVolumes
        ? [
              ...volumes.map((v) => ({
                  label: t('manga:volume', { volume: v }),
                  items: volumeChapters(v),
              })),
              {
                  label: t('manga:standalone_chapters'),
                  items: chapters.filter((c) => c.volume_number == null),
              },
          ].filter((g) => g.items.length > 0)
        : [{ label: '', items: chapters }];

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
        <Section title={unitCount(t, total, volumesOnly)} icon={<BookOpenText />} actions={pager}>
            {isLoading ? (
                <LoadingState label={t('manga:loading_chapters')} />
            ) : error ? (
                <ErrorState error={error} />
            ) : chapters.length === 0 ? (
                <EmptyState title={t('manga:no_chapters')} icon={<BookOpenText />} />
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
                                {group.items.map((chapter) => (
                                    <ChapterCard
                                        key={chapter.id}
                                        chapter={chapter}
                                        upNext={chapter.id === next?.nextChapterId}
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

export default function MangaPage() {
    const { t } = useTranslation(['manga']);
    const { mangaid = '' } = useParams<{ mangaid: string }>();
    const {
        data: manga,
        isLoading,
        error,
    } = useApiQuery<MangaDetails>(['manga', mangaid], `/api/v1/mangas/${mangaid}`);
    const shouldBlur = useCoverBlur();
    useDocumentTitle(manga ? manga.display_title || manga.title : undefined);

    if (isLoading) return <LoadingState label={t('manga:loading_details')} />;
    if (error || !manga) return <ErrorState error={error ?? 'Not found'} />;

    return (
        <div className="flex flex-col gap-12">
            <MangaHeader manga={manga} />
            <Chapters
                mangaId={manga.id}
                volumesOnly={manga.volumesOnly}
                blurCovers={shouldBlur(manga.content_rating)}
            />
        </div>
    );
}
