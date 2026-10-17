import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
    BookmarkMinus,
    BookmarkPlus,
    BookOpenText,
    Brush,
    ChevronLeft,
    ChevronRight,
    EllipsisVertical,
    NotebookPen,
    Pen,
    Play,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import type {
    ContentRating,
    MangaWithChapterCount,
} from '@inkami/shared/interfaces/MangaAttributes';
import type { ChapterPage } from '@inkami/shared/interfaces/ChapterAttributes';
import type { NextChapterToRead } from '@inkami/shared/interfaces/ReadingStateAttributes';
import type { ReadingListMangaAttributes } from '@inkami/shared/interfaces/ReadingListAttributes';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApiQuery } from '@/hooks/rq';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu';
import { toastManager } from '@/components/ui/toast';
import { Cover } from '@/components/common/Cover';
import { mangaCoverUrl } from '@/components/common/MangaGrid';
import { Section } from '@/components/common/Section';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { ChapterCard } from './ChapterCard';
import { ConfirmDeleteDialog } from './ConfirmDialog';
import { EditMangaDialog } from './EditMangaDialog';

const PAGE_SIZE = 50;
const TAG_ORDER = { red: 0, yellow: 1, normal: 2 } as const;
// Spelled out so Tailwind generates the classes.
const RATING_CLASS: Record<ContentRating, string> = {
    safe: 'text-rating-safe',
    suggestive: 'text-rating-suggestive',
    erotica: 'text-rating-erotica',
    pornographic: 'text-rating-pornographic',
};

function MangaHeader({ manga }: { manga: MangaWithChapterCount }) {
    const { t } = useTranslation(['manga', 'common']);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data: user } = useCurrentUser();
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [expanded, setExpanded] = useState(false);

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

    return (
        <div className="flex flex-col gap-6 md:flex-row md:gap-8">
            <Cover
                src={mangaCoverUrl(manga)}
                alt={title}
                className="mx-auto w-48 shrink-0 md:mx-0 md:w-56"
            />
            <div className="flex min-w-0 flex-col gap-4">
                <div>
                    <h1 className="font-semibold text-3xl tracking-tight">{title}</h1>
                    {manga.alt_title && (
                        <p className="mt-1 text-lg text-muted-foreground">{manga.alt_title}</p>
                    )}
                </div>

                {(manga.nsfw || tags.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                        {manga.nsfw && (
                            <Badge variant="destructive">
                                <TriangleAlert />
                                {t('manga:nsfw')}
                            </Badge>
                        )}
                        {tags.map((tag) => (
                            <Badge
                                key={tag.id}
                                variant={
                                    tag.color === 'red'
                                        ? 'error'
                                        : tag.color === 'yellow'
                                          ? 'warning'
                                          : 'secondary'
                                }
                            >
                                {tag.name}
                            </Badge>
                        ))}
                    </div>
                )}

                {manga.description && (
                    <button
                        type="button"
                        onClick={() => setExpanded((e) => !e)}
                        className="text-start text-muted-foreground text-sm"
                    >
                        <p className={expanded ? undefined : 'line-clamp-3'}>{manga.description}</p>
                    </button>
                )}

                <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm [&_svg]:size-4 [&_svg]:text-muted-foreground">
                    {manga.content_rating && (
                        <div
                            className={cn(
                                'flex items-center gap-1.5',
                                RATING_CLASS[manga.content_rating]
                            )}
                        >
                            {t(`common:content_rating_${manga.content_rating}`)}
                        </div>
                    )}
                    {manga.author && (
                        <div className="flex items-center gap-1.5" title={t('manga:author')}>
                            <NotebookPen />
                            {manga.author}
                        </div>
                    )}
                    {manga.artist && (
                        <div className="flex items-center gap-1.5" title={t('manga:artist')}>
                            <Brush />
                            {manga.artist}
                        </div>
                    )}
                    <div className="flex items-center gap-1.5">
                        <BookOpenText />
                        {t(
                            manga.chapterCount === 1
                                ? 'manga:chapter_count'
                                : 'manga:chapter_count_plural',
                            {
                                count: manga.chapterCount,
                            }
                        )}
                    </div>
                </dl>

                <div className="mt-auto flex flex-wrap gap-2">
                    {next?.nextChapterId && (
                        <Button
                            render={
                                <Link
                                    to={`/reader/${next.nextChapterId}?startPage=${next.currentPage || 0}&from=manga`}
                                />
                            }
                        >
                            <Play />
                            {started ? t('manga:continue_reading') : t('manga:start_reading')}
                        </Button>
                    )}
                    <Button
                        variant="outline"
                        loading={toggleList.isPending}
                        onClick={() => toggleList.mutate()}
                    >
                        {onList ? <BookmarkMinus /> : <BookmarkPlus />}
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
                                        size="icon"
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
                                <MenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                                    <Trash2 />
                                    {t('manga:delete_manga')}
                                </MenuItem>
                            </MenuPopup>
                        </Menu>
                    )}
                </div>
            </div>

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

function Chapters({ mangaId }: { mangaId: string }) {
    const { t } = useTranslation(['manga', 'common']);
    const [page, setPage] = useState(0);

    const { data, isLoading, error, isFetching } = useApiQuery<ChapterPage>(
        ['mangaChapters', mangaId, { offset: page * PAGE_SIZE, limit: PAGE_SIZE }],
        `/api/v1/mangas/${mangaId}/chapters`,
        { placeholderData: (previous) => previous }
    );

    const total = data?.total ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const chapters = data?.items ?? [];

    // Group by volume only when it adds structure: several volumes, and at least
    // one of them holding more than a single chapter.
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
        <div className="flex items-center gap-1 text-sm">
            <Button
                variant="ghost"
                size="icon-sm"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Previous page"
            >
                <ChevronLeft />
            </Button>
            <span className="tabular-nums">
                {page + 1} / {pageCount}
            </span>
            <Button
                variant="ghost"
                size="icon-sm"
                disabled={page + 1 >= pageCount}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Next page"
            >
                <ChevronRight />
            </Button>
        </div>
    );

    return (
        <Section title={t('manga:chapter_count_plural', { count: total })} actions={pager}>
            {isLoading ? (
                <LoadingState label={t('manga:loading_chapters')} />
            ) : error ? (
                <ErrorState error={error} />
            ) : chapters.length === 0 ? (
                <EmptyState title={t('manga:no_chapters')} icon={<BookOpenText />} />
            ) : (
                <div className={'flex flex-col gap-8 ' + (isFetching ? 'opacity-60' : '')}>
                    {groups.map((group) => (
                        <div key={group.label} className="flex flex-col gap-3">
                            {group.label && (
                                <h3 className="font-medium text-muted-foreground">{group.label}</h3>
                            )}
                            <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
                                {group.items.map((chapter) => (
                                    <ChapterCard key={chapter.id} chapter={chapter} />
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
    } = useApiQuery<MangaWithChapterCount>(['manga', mangaid], `/api/v1/mangas/${mangaid}`);
    useDocumentTitle(manga ? manga.display_title || manga.title : undefined);

    if (isLoading) return <LoadingState label={t('manga:loading_details')} />;
    if (error || !manga) return <ErrorState error={error ?? 'Not found'} />;

    return (
        <div className="flex flex-col gap-10">
            <MangaHeader manga={manga} />
            <Chapters mangaId={manga.id} />
        </div>
    );
}
