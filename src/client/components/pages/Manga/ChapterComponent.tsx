import { Link } from 'react-router';
import Modal from '../../common/Modal';
import Popover from '../../common/Popover';
import {
    BookCheck,
    BookX,
    Copy,
    Download,
    EllipsisVertical,
    FileMinus2,
    Pen,
    Trash2,
} from 'lucide-react';
import { ButtonHTMLAttributes, FC, forwardRef, useState } from 'react';
import { ChapterAttributesWithProgress } from '../../../../common/interfaces/ChapterAttributes';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import EditChapterDataModal from './EditChapterDataModal';
import useDeveloperMode from '../../../hooks/useDeveloperMode';

const ChapterOptionsButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
    (props, ref) => (
        <button
            ref={ref}
            type="button"
            onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                alert('More options coming soon!');
            }}
            className="btn-sm-secondary  hover:bg-secondary"
            {...props}
        >
            <EllipsisVertical />
        </button>
    )
);

ChapterOptionsButton.displayName = 'ChapterOptionsButton';

const ChapterComponent: FC<{
    chapter: ChapterAttributesWithProgress;
    mangaId: string;
}> = ({ mangaId, chapter }) => {
    const { t } = useTranslation(['common', 'manga']);
    const { data: user } = useCurrentUser();

    const [popoverOpen, setPopoverOpen] = useState(false);
    const [deleteFirstImageConfirmOpen, setDeleteFirstImageConfirmOpen] = useState(false);
    const [deleteChapterConfirmOpen, setDeleteChapterConfirmOpen] = useState(false);
    const [deleteLocalFilesWhenDeletingChapter, setDeleteLocalFilesWhenDeletingChapter] =
        useState(false);

    const [editChapterModalOpen, setEditChapterModalOpen] = useState(false);

    const [isDeveloperMode] = useDeveloperMode();

    const queryClient = useQueryClient();

    const updateChapterProgress = useMutation({
        mutationFn: async (data: { chapterId: string; currentPage: number }) => {
            const response = await fetch('/api/v1/reading/chapterProgress', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    chapterId: data.chapterId,
                    currentPage: data.currentPage,
                }),
            });
            if (!response.ok) {
                throw new Error('Failed to update chapter progress');
            }
            return response.json();
        },

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['mangaChapters', mangaId],
            });
        },
        onError: (err) => {
            console.error('Failed to update chapter progress:', err);
            alert('Failed to update chapter progress');
        },
    });

    const deleteFirstImage = useMutation({
        mutationFn: async (chapterId: string) => {
            const response = await fetch(`/api/v1/chapters/${chapterId}/firstpage`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
            });
            if (!response.ok) {
                throw new Error('Failed to delete first image');
            }
            return;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['mangaChapters', mangaId],
                exact: false,
            });
        },
        onError: (err) => {
            console.error('Failed to delete first image:', err);
            alert('Failed to delete first image');
        },
    });

    const deleteChapter = useMutation({
        mutationFn: async ({
            chapterId,
            removeFiles,
        }: {
            chapterId: string;
            removeFiles: boolean;
        }) => {
            const response = await fetch(
                `/api/v1/chapters/${chapterId}?removeFiles=${removeFiles}`,
                {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                }
            );
            if (!response.ok) {
                throw new Error('Failed to delete chapter');
            }
            return;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['mangaChapters', mangaId],
                exact: false,
            });
        },
        onError: (err) => {
            console.error('Failed to delete chapter:', err);
            alert('Failed to delete chapter');
        },
    });

    const handleMarkAsRead = () => {
        if (!chapter.total_pages) return;
        updateChapterProgress.mutate({
            chapterId: chapter.id.toString(),
            currentPage: chapter.total_pages,
        });
        setPopoverOpen(false);
    };

    const handleMarkAsUnread = () => {
        updateChapterProgress.mutate({
            chapterId: chapter.id.toString(),
            currentPage: 0,
        });
        setPopoverOpen(false);
    };

    const copyChapterIdToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(chapter.id.toString());
            setPopoverOpen(false);
        } catch (err) {
            console.error('Failed to copy chapter ID:', err);
            alert('Failed to copy chapter ID to clipboard');
        }
    };

    const progress =
        chapter.total_pages && chapter.current_page
            ? (chapter.current_page / chapter.total_pages) * 100
            : 0;

    return (
        <>
            <div className="flex flex-col items-center group relative">
                <Link
                    to={`/reader/${chapter.id}?startPage=${chapter.current_page || 0}&from=manga`}
                    className="relative w-full aspect-[2/3] mb-2 rounded-md border-2 border-transparent group-hover:border-border transition-colors duration-100 block overflow-hidden"
                >
                    <img
                        src={`/api/v1/chapters/${chapter.id}/cover?v=${chapter.cover_version}`}
                        alt={`Cover for chapter ${chapter.chapter_number}`}
                        className="w-full h-full object-cover rounded-md transition-transform duration-300 ease-out group-hover:scale-105"
                        loading="lazy"
                    />

                    {/* Loading Placeholder */}
                    <div className="absolute inset-0 bg-accent animate-pulse rounded-md -z-10"></div>

                    {/* Progress Bar */}
                    <div className="absolute left-0 bottom-0 w-full h-1">
                        <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${progress}%` }}
                        ></div>
                    </div>
                </Link>
                <div className="absolute top-1 right-1 gap-1 opacity-0 group-hover:opacity-100 pointer-events-auto transition-opacity z-50">
                    <Popover
                        open={popoverOpen}
                        setOpen={setPopoverOpen}
                        ButtonComponent={ChapterOptionsButton}
                        align="right"
                        popoverClassName=""
                    >
                        <div className="bg-card flex flex-col gap-1 py-0">
                            <a
                                href={`/api/v1/chapters/${chapter.id}/download`}
                                download
                                className="btn bg-transparent justify-start text-foreground shadow-none hover:bg-secondary"
                            >
                                <Download /> {t('manga:download_chapter')}
                            </a>
                            <button
                                className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                                onClick={handleMarkAsRead}
                            >
                                <BookCheck /> {t('manga:mark_as_read')}
                            </button>
                            <button
                                className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                                onClick={handleMarkAsUnread}
                            >
                                <BookX /> {t('manga:mark_as_unread')}
                            </button>
                            {user && user.role === 'admin' && (
                                <>
                                    <button
                                        className="btn bg-transparent justify-start
                                    text-foreground shadow-none -mt-1
                                    hover:bg-secondary"
                                        onClick={() => {
                                            setDeleteFirstImageConfirmOpen(true);
                                            setPopoverOpen(false);
                                        }}
                                    >
                                        <FileMinus2 />
                                        {t('manga:delete_first_image')}
                                    </button>
                                    <button
                                        className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                                        onClick={() => {
                                            setEditChapterModalOpen(true);
                                            setPopoverOpen(false);
                                        }}
                                    >
                                        <Pen /> {t('manga:edit_metadata')}
                                    </button>
                                    <button
                                        className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                                        onClick={() => {
                                            setDeleteChapterConfirmOpen(true);
                                            setPopoverOpen(false);
                                        }}
                                    >
                                        <Trash2 /> {t('manga:delete_chapter')}
                                    </button>
                                </>
                            )}
                            {isDeveloperMode && (
                                <button
                                    className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                                    onClick={copyChapterIdToClipboard}
                                >
                                    <Copy />
                                    {t('manga:copy_chapter_id')}
                                </button>
                            )}
                        </div>
                    </Popover>
                </div>

                <Link
                    to={`/reader/${chapter.id}?startPage=${chapter.current_page || 0}`}
                    className="text-lg font-semibold"
                >
                    {chapter.title || t('manga:untitled_chapter')}
                </Link>
                <p className="text-sm text-muted-foreground">
                    {chapter.chapter_number
                        ? t('manga:chapter_num', { num: chapter.chapter_number })
                        : t('manga:no_chapter_num')}
                </p>
            </div>
            {deleteFirstImageConfirmOpen && (
                <Modal
                    isOpen={deleteFirstImageConfirmOpen}
                    onClose={() => setDeleteFirstImageConfirmOpen(false)}
                >
                    <h2 className="text-xl font-semibold">
                        {t('manga:confirm_delete_first_image')}
                    </h2>
                    <p>{t('manga:confirm_delete_first_image_description')}</p>
                    <div className="flex justify-end gap-2">
                        <button
                            className="btn bg-secondary"
                            onClick={() => setDeleteFirstImageConfirmOpen(false)}
                        >
                            {t('common:cancel')}
                        </button>
                        <button
                            className="btn-destructive"
                            onClick={() => {
                                deleteFirstImage.mutate(chapter.id.toString());
                                setDeleteFirstImageConfirmOpen(false);
                            }}
                        >
                            {t('common:confirm_delete')}
                        </button>
                    </div>
                </Modal>
            )}
            {deleteChapterConfirmOpen && (
                <Modal
                    isOpen={deleteChapterConfirmOpen}
                    onClose={() => setDeleteChapterConfirmOpen(false)}
                >
                    <h2 className="text-xl font-semibold">{t('manga:delete_chapter')}</h2>
                    <p>{t('manga:confirm_delete_chapter_description')}</p>
                    <label className="inline-flex items-center">
                        <input
                            type="checkbox"
                            className="input"
                            checked={deleteLocalFilesWhenDeletingChapter}
                            onChange={(e) => {
                                setDeleteLocalFilesWhenDeletingChapter(e.target.checked);
                            }}
                        />
                        <span className="ml-2">
                            {t('manga:delete_local_files_when_deleting_chapter')}
                        </span>
                    </label>
                    <div className="flex justify-end gap-2">
                        <button
                            className="btn bg-secondary"
                            onClick={() => {
                                setDeleteChapterConfirmOpen(false);
                                setDeleteLocalFilesWhenDeletingChapter(false);
                            }}
                        >
                            {t('common:cancel')}
                        </button>
                        <button
                            className="btn-destructive"
                            onClick={() => {
                                deleteChapter.mutate({
                                    chapterId: chapter.id.toString(),
                                    removeFiles: deleteLocalFilesWhenDeletingChapter,
                                });
                                setDeleteChapterConfirmOpen(false);
                                setDeleteLocalFilesWhenDeletingChapter(false);
                            }}
                        >
                            {t('common:confirm_delete')}
                        </button>
                    </div>
                </Modal>
            )}
            <EditChapterDataModal
                isOpen={editChapterModalOpen}
                onClose={() => setEditChapterModalOpen(false)}
                chapterId={chapter.id}
            />
        </>
    );
};

export default ChapterComponent;
