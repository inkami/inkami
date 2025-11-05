import { FC, useEffect, useState } from 'react';
import { ChapterAttributes } from '../../../../common/interfaces/ChapterAttributes';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Modal from '../../common/Modal';
import { FormErrorBox } from '../../common/FormErrorBox';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';

interface EditChapterDataModalProps {
    chapterId: number;
    isOpen: boolean;
    onClose: () => void;
}

function releaseDateToInputValue(releaseDate: string | Date | null | undefined): string | null {
    if (!releaseDate) return null;
    const date = new Date(releaseDate);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

const EditChapterDataModal: FC<EditChapterDataModalProps> = ({ chapterId, isOpen, onClose }) => {
    const { t } = useTranslation(['manga', 'common']);
    // const [activeTab, setActiveTab] = useState<'metadata' | 'cover'>('metadata');

    const [title, setTitle] = useState<string>('');
    const [volumeNumber, setVolumeNumber] = useState<number | null>(null);
    const [chapterNumber, setChapterNumber] = useState<number>(0);
    const [releaseDate, setReleaseDate] = useState<string | null>(null);
    const [updateError, setUpdateError] = useState<string | null>(null);

    const queryClient = useQueryClient();

    const {
        data: chapter,
        isLoading: chapterLoading,
        error: chapterError,
        refetch: refetchChapter,
    } = useApiQuery<ChapterAttributes>(['chapter', chapterId], `/api/v1/chapters/${chapterId}`, {
        enabled: false,
        refetchOnWindowFocus: false,
    });

    useEffect(() => {
        if (!isOpen) return;
        refetchChapter();
    }, [isOpen, refetchChapter]);

    useEffect(() => {
        if (chapter) {
            setTitle(chapter.title || '');
            setVolumeNumber(
                chapter.volume_number !== undefined && chapter.volume_number !== null
                    ? chapter.volume_number
                    : null
            );
            setChapterNumber(chapter.chapter_number);
            setReleaseDate(releaseDateToInputValue(chapter.release_date));
        }
    }, [chapter]);

    const resetForm = () => {
        if (chapter) {
            setTitle(chapter.title || '');
            setVolumeNumber(
                chapter.volume_number !== undefined && chapter.volume_number !== null
                    ? chapter.volume_number
                    : null
            );
            setChapterNumber(chapter.chapter_number);
            setReleaseDate(releaseDateToInputValue(chapter.release_date));
        }

        setUpdateError(null);
    };

    const saveMutation = useMutation({
        mutationFn: async ({
            title,
            volumeNumber,
            chapterNumber,
            releaseDate,
        }: {
            title: string;
            volumeNumber: number | null;
            chapterNumber: number | null;
            releaseDate: string | null;
        }) => {
            const response = await fetch(`/api/v1/chapters/${chapterId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    title: title || null,
                    volume_number: volumeNumber,
                    chapter_number: chapterNumber === null ? undefined : chapterNumber,
                    release_date: releaseDate,
                }),
            });

            if (!response.ok) {
                const cause = await response.json();
                console.log('Failed to update manga metadata:', cause);
                throw new Error('Failed to update manga metadata: ' + cause.error);
            }

            return response.json();
        },
        onSuccess: (data: any) => {
            try {
                // Update local query cache so the chapter list and chapter detail reflect the changes immediately without a full page reload.
                const queries = queryClient.getQueriesData({ queryKey: ['mangaChapters'] });
                for (const [key, oldData] of queries) {
                    if (!oldData) continue;

                    if (
                        typeof oldData === 'object' &&
                        oldData !== null &&
                        'items' in (oldData as any)
                    ) {
                        queryClient.setQueryData(key, (prev: any) => {
                            if (!prev) return prev;
                            return {
                                ...prev,
                                items: (prev.items || []).map((c: any) =>
                                    c.id === data.id ? data : c
                                ),
                            };
                        });
                        continue;
                    }

                    if (Array.isArray(oldData)) {
                        queryClient.setQueryData(key, (prev: any) =>
                            prev.map((c: any) => (c.id === data.id ? data : c))
                        );
                        continue;
                    }

                    if ((oldData as any).pages && Array.isArray((oldData as any).pages)) {
                        queryClient.setQueryData(key, (prev: any) => {
                            if (!prev) return prev;
                            return {
                                ...prev,
                                pages: prev.pages.map((page: any) =>
                                    page.map((c: any) => (c.id === data.id ? data : c))
                                ),
                            };
                        });
                    }
                }
            } catch {
                // ignore
            }

            closeModal();
        },
        onError: (error: Error) => {
            setUpdateError(error.message);
        },
    });

    const closeModal = () => {
        resetForm();
        onClose();
    };

    return (
        <Modal isOpen={isOpen} onClose={closeModal}>
            {!chapter && chapterLoading && <LoadingDisplay />}
            {!chapter && chapterError && <FormErrorBox error={chapterError.message} />}
            {chapter && (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        saveMutation.mutate({
                            title,
                            volumeNumber,
                            chapterNumber,
                            releaseDate,
                        });
                    }}
                >
                    {updateError && <FormErrorBox error={updateError} />}
                    <h2 className="text-2xl font-semibold mb-6">{t('manga:edit_chapter_data')}</h2>
                    <div className="form grid sm:grid-cols-2 gap-6">
                        <div className="grid gap-3">
                            <label htmlFor="title">{t('manga:edit_chapter_title')}</label>
                            <input
                                type="text"
                                id="title"
                                value={title}
                                placeholder={chapter.title || `Ch ${chapter.chapter_number}`}
                                onChange={(e) => setTitle(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-3">
                            <label htmlFor="release_date">
                                {t('manga:edit_chapter_release_date')}
                            </label>
                            <input
                                type="date"
                                id="release_date"
                                placeholder={
                                    chapter.release_date
                                        ? new Date(chapter.release_date).toLocaleDateString()
                                        : ''
                                }
                                value={releaseDate || undefined}
                                onChange={(e) => setReleaseDate(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-3 grow">
                            <label htmlFor="volumeNumber">
                                {t('manga:edit_chapter_volume_number')}
                            </label>
                            <input
                                type="number"
                                id="volumeNumber"
                                value={volumeNumber !== null ? volumeNumber : ''}
                                placeholder={t('manga:edit_chapter_volume_number_placeholder')}
                                onChange={(e) =>
                                    setVolumeNumber(
                                        e.target.value === '' ? null : parseInt(e.target.value, 10)
                                    )
                                }
                            />
                        </div>
                        <div className="grid gap-3 grow">
                            <label htmlFor="chapterNumber">{t('manga:edit_chapter_number')}</label>
                            <input
                                type="number"
                                id="chapterNumber"
                                value={chapterNumber}
                                placeholder={chapter.chapter_number.toString()}
                                onChange={(e) => setChapterNumber(parseFloat(e.target.value))}
                            />
                        </div>
                    </div>
                    <div className="flex items-center justify-end gap-3 mt-6">
                        <button type="button" className="btn btn-secondary" onClick={closeModal}>
                            {t('common:cancel')}
                        </button>
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={saveMutation.isPending}
                        >
                            {saveMutation.isPending ? t('common:saving') : t('common:save_changes')}
                        </button>
                    </div>
                </form>
            )}
        </Modal>
    );
};

export default EditChapterDataModal;
