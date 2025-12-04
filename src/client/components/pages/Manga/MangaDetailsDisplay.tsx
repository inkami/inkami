import { FC, JSX, memo, useState } from 'react';
import {
    ContentRating,
    MangaWithChapterCount,
} from '../../../../common/interfaces/MangaAttributes';
import {
    BookmarkMinus,
    BookmarkPlus,
    BookOpenText,
    Brush,
    Check,
    CircleX,
    Copy,
    Flame,
    Grid2X2Plus,
    LoaderCircle,
    Moon,
    NotebookPen,
    OctagonAlert,
    Pen,
    Play,
    Smile,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import { NextChapterToRead } from '../../../../common/interfaces/ReadingStateAttributes';
import { Link, useNavigate } from 'react-router';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { useTranslation } from 'react-i18next';
import MangaCover from '../../common/MangaCover';
import Modal from '../../common/Modal';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Tag from '../../common/Tag';
import { useApiQuery } from '../../../hooks/rq';
import { ReadingListMangaAttributes } from '../../../../common/interfaces/ReadingListAttributes';
import useDeveloperMode from '../../../hooks/useDeveloperMode';

interface MangaDetailsDisplayProps {
    manga: MangaWithChapterCount;
    nextChapter: NextChapterToRead | null | undefined;
    showEditMetadataModal: () => void;
}

const MangaDetailsDisplay: FC<MangaDetailsDisplayProps> = ({
    manga,
    showEditMetadataModal,
    nextChapter,
}) => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { t } = useTranslation(['common', 'manga']);
    const { data: user } = useCurrentUser();

    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const showDeleteModal = () => setDeleteModalOpen(true);
    const closeDeleteModal = () => setDeleteModalOpen(false);
    const [deleteFiles, setDeleteFiles] = useState(false);

    const [isDeveloperMode] = useDeveloperMode();
    const [copiedIdToClipboard, setCopiedIdToClipboard] = useState(false);

    const {
        data: readingList,
        isLoading: readingListLoading,
        error: readingListError,
    } = useApiQuery<ReadingListMangaAttributes[], Error>(['readingList'], '/api/v1/readinglists');

    const deleteManga = useMutation({
        mutationFn: async ({ mangaId, removeFiles }: { mangaId: string; removeFiles: boolean }) => {
            const response = await fetch(`/api/v1/mangas/${mangaId}?removeFiles=${removeFiles}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
            });
            if (!response.ok) {
                throw new Error('Failed to delete manga');
            }
            return;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['manga', manga.id],
            });
            queryClient.invalidateQueries({ queryKey: ['mangas'], exact: false });
            navigate('/');
        },
        onError: (err) => {
            console.error('Failed to delete manga:', err);
            alert('Failed to delete manga');
        },
    });

    const addMangaToReadingList = useMutation({
        mutationFn: async (mangaId: string) => {
            const response = await fetch(`/api/v1/readinglists/${mangaId}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
            });
            if (!response.ok) {
                throw new Error('Failed to add manga to reading list');
            }
            return;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['readingList'],
            });
        },
        onError: (err) => {
            console.error('Failed to add manga to reading list:', err);
            alert('Failed to add manga to reading list');
        },
    });

    const removeMangaFromReadingList = useMutation({
        mutationFn: async (mangaId: string) => {
            const response = await fetch(`/api/v1/readinglists/${mangaId}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
            });
            if (!response.ok) {
                throw new Error('Failed to remove manga from reading list');
            }
            return;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['readingList'],
            });
        },
        onError: (err) => {
            console.error('Failed to remove manga from reading list:', err);
            alert('Failed to remove manga from reading list');
        },
    });

    const contentRatingIconMap: Record<ContentRating, JSX.Element> = {
        safe: <Smile className="h-4 w-4" />,
        suggestive: <Moon className="h-4 w-4" />,
        erotica: <Flame className="h-4 w-4" />,
        pornographic: <OctagonAlert className="h-4 w-4" />,
    };

    // sort by tag color (red tags first, the yellow ones, then the normal ones)
    const sortedTags = manga.Tags.sort((a, b) => {
        const colorPriority = {
            red: 1,
            yellow: 2,
            normal: 3,
        };
        return (
            (colorPriority[a.color as keyof typeof colorPriority] || 4) -
            (colorPriority[b.color as keyof typeof colorPriority] || 4)
        );
    }).map((tag) => tag);

    const copyMangaIdToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(manga.id.toString());
            setCopiedIdToClipboard(true);
            setTimeout(() => setCopiedIdToClipboard(false), 2000);
        } catch (err) {
            console.error('Failed to copy manga ID:', err);
            alert('Failed to copy manga ID to clipboard');
        }
    };

    return (
        <div className="flex flex-col gap-6">
            <div className="w-full flex flex-col md:flex-row gap-6">
                <MangaCover
                    manga={manga}
                    noImgClassName="w-60 min-w-57 h-85"
                    className="w-auto max-w-50 md:max-w-none md:h-85 object-contain"
                />
                <div>
                    <h1 className="text-4xl mb-1.5 font-semibold flex items-center justify-between gap-3">
                        {manga.display_title || manga.title}
                        {isDeveloperMode && (
                            <button
                                className="badge-secondary cursor-pointer"
                                onClick={copyMangaIdToClipboard}
                            >
                                {manga.id}
                                {copiedIdToClipboard ? <Check /> : <Copy />}
                            </button>
                        )}
                    </h1>
                    {manga.alt_title && (
                        <span className="text-xl font-normal text-muted-foreground mb-3 block">
                            {manga.alt_title}
                        </span>
                    )}
                    <div className="flex flex-wrap gap-1.5 mb-3">
                        {manga.nsfw && (
                            <span className="badge bg-destructive">
                                <TriangleAlert />
                                {t('manga:nsfw')}
                            </span>
                        )}
                        {sortedTags.length > 0 &&
                            sortedTags.map((tag, index) => (
                                <Tag name={tag.name} color={tag.color} key={index} />
                            ))}
                    </div>
                    {manga.description && (
                        <p className="text-muted-foreground line-clamp-3">{manga.description}</p>
                    )}
                    {manga.content_rating && (
                        <div
                            className={
                                'flex items-center gap-2 mt-3 rating-' + manga.content_rating
                            }
                        >
                            {contentRatingIconMap[manga.content_rating]}
                            {manga.content_rating[0].toUpperCase() + manga.content_rating.slice(1)}
                        </div>
                    )}
                    {manga.author && (
                        <div className="flex items-center gap-2 mt-3" title={t('manga:author')}>
                            <NotebookPen className="h-4 w-4" />
                            <span>{manga.author}</span>
                        </div>
                    )}
                    {manga.artist && (
                        <div className="flex items-center gap-2 mt-3" title={t('manga:artist')}>
                            <Brush className="h-4 w-4" />
                            <span>{manga.artist}</span>
                        </div>
                    )}
                    <div className="flex items-center gap-2 mt-3">
                        <BookOpenText className="h-4 w-4" />
                        <span>
                            {manga.chapterCount > 1
                                ? t('manga:chapter_count_plural', { count: manga.chapterCount })
                                : t('manga:chapter_count', { count: manga.chapterCount })}
                        </span>
                    </div>
                </div>
            </div>
            <div className="flex flex-col md:flex-row flex-center gap-3">
                {nextChapter?.nextChapterId && (
                    <Link
                        to={`/reader/${nextChapter.nextChapterId}?startPage=${nextChapter.currentPage || 0}&from=manga`}
                        className="btn"
                    >
                        <Play />
                        {nextChapter.chapterNumber > 1 ||
                        (nextChapter.currentPage && nextChapter.currentPage > 0)
                            ? t('manga:continue_reading')
                            : t('manga:start_reading')}
                    </Link>
                )}
                {!readingListLoading &&
                    !readingListError &&
                    !removeMangaFromReadingList.isPending &&
                    !addMangaToReadingList.isPending &&
                    (readingList?.some((item) => item.id.toString() === manga.id.toString()) ? (
                        <button
                            className="btn btn-secondary"
                            onClick={() => removeMangaFromReadingList.mutate(manga.id.toString())}
                        >
                            <BookmarkMinus />
                            {t('manga:remove_from_reading_list')}
                        </button>
                    ) : (
                        <button
                            className="btn btn-secondary"
                            onClick={() => addMangaToReadingList.mutate(manga.id.toString())}
                        >
                            <BookmarkPlus />
                            {t('manga:add_to_reading_list')}
                        </button>
                    ))}
                {(readingListLoading ||
                    removeMangaFromReadingList.isPending ||
                    addMangaToReadingList.isPending) && (
                    <button
                        className="btn btn-secondary"
                        onClick={() => removeMangaFromReadingList.mutate(manga.id.toString())}
                        disabled
                    >
                        <LoaderCircle className="animate-spin" />
                        {t('common:loading')}
                    </button>
                )}
                {(readingListError ||
                    removeMangaFromReadingList.isError ||
                    addMangaToReadingList.isError) && (
                    <button
                        className="btn btn-secondary"
                        onClick={() => removeMangaFromReadingList.mutate(manga.id.toString())}
                        disabled
                    >
                        <CircleX />
                        {t('common:error')}
                    </button>
                )}
                {user && user.role === 'admin' && (
                    <>
                        <button className="btn btn-secondary">
                            <Grid2X2Plus />
                            {t('manga:add_to_collection')}
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={showEditMetadataModal}
                            title={t('manga:edit_metadata')}
                        >
                            <Pen />
                            <span className="md:hidden">{t('manga:edit_metadata')}</span>
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={showDeleteModal}
                            title={t('manga:delete_manga')}
                        >
                            <Trash2 />
                            <span className="md:hidden">{t('manga:delete_manga')}</span>
                        </button>
                    </>
                )}
            </div>
            <Modal isOpen={deleteModalOpen} onClose={closeDeleteModal}>
                <div>
                    <h2 className="text-2xl font-semibold mb-4">{t('manga:delete_manga')}</h2>
                    <p className="mb-4">{t('manga:delete_manga_description')}</p>
                    <div className="form-control mb-4">
                        <label className="cursor-pointer label">
                            <input
                                type="checkbox"
                                className="input"
                                checked={deleteFiles}
                                onChange={(e) => setDeleteFiles(e.target.checked)}
                            />
                            <span className="label-text">
                                {t('manga:delete_local_files_when_deleting_manga')}
                            </span>
                        </label>
                    </div>
                    <div className="flex justify-end gap-3">
                        <button
                            className="btn btn-secondary"
                            onClick={() => {
                                closeDeleteModal();
                                setDeleteFiles(false);
                            }}
                        >
                            {t('common:cancel')}
                        </button>
                        <button
                            className="btn btn-destructive"
                            onClick={() => {
                                deleteManga.mutate({
                                    mangaId: manga.id.toString(),
                                    removeFiles: deleteFiles,
                                });
                                closeDeleteModal();
                                setDeleteFiles(false);
                            }}
                        >
                            {t('common:confirm_delete')}
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default memo(MangaDetailsDisplay);
