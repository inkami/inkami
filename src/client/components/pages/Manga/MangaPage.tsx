import { useParams } from 'react-router';
import Header from '../../layout/Header';
import { useQueryClient } from '@tanstack/react-query';
import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import ChaptersDisplay from './ChaptersDisplay';
import {
    ChapterAttributesWithProgress,
    ChapterPage,
} from '../../../../common/interfaces/ChapterAttributes';
import MangaDetailsDisplay, { EnhancedReadingState } from './MangaDetailsDisplay';
import { useCallback, useEffect, useState } from 'react';
import EditMetaDataModal from './EditMetaDataModal';
import { ReadingStateAttributes } from '../../../../common/interfaces/ReadingStateAttributes';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import Page from '../Page';
import { useApiQuery } from '../../../hooks/rq';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const DEFAULT_LIMIT = 50;
const SMALLEST_LIMIT = 25;

interface PaginationControlsProps {
    page: number;
    pageCount: number;
    limit: number;
    total: number;
    isFetching: boolean;
    disabledPrev: boolean;
    disabledNext: boolean;
    onPrev: () => void;
    onNext: () => void;
    onLimitChange: (n: number) => void;
}

const PaginationControls = ({
    page,
    pageCount,
    limit,
    total,
    isFetching,
    disabledPrev,
    disabledNext,
    onPrev,
    onNext,
    onLimitChange,
}: PaginationControlsProps) => {
    const from = total === 0 ? 0 : page * limit + 1;
    const to = Math.min(total, (page + 1) * limit);

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 my-4">
            <div className="text-sm opacity-80">
                Showing <span className="font-medium">{from}</span>–
                <span className="font-medium">{to}</span> of{' '}
                <span className="font-medium">{total}</span>{' '}
                {isFetching && <span className="ml-2">· loading…</span>}
            </div>
            <div className="flex items-center gap-3">
                <select
                    className="select"
                    value={limit}
                    onChange={(e) => onLimitChange(Number(e.target.value))}
                >
                    {[25, 50, 75, 100].map((n) => (
                        <option key={n} value={n}>
                            {n} / page
                        </option>
                    ))}
                </select>
                <div className="flex items-center gap-2">
                    <button className="btn-sm-icon-ghost" onClick={onPrev} disabled={disabledPrev}>
                        <ChevronLeft />
                    </button>
                    <span className="text-sm">
                        Page <span className="font-medium">{page + 1}</span> / {pageCount}
                    </span>
                    <button className="btn-sm-icon-ghost" onClick={onNext} disabled={disabledNext}>
                        <ChevronRight />
                    </button>
                </div>
            </div>
        </div>
    );
};

const MangaPage = () => {
    const { mangaid } = useParams<{ mangaid: string }>();
    const queryClient = useQueryClient();
    const [showEditMetadataModal, setShowEditMetadataModal] = useState(false);
    const [isRescanLoading, setIsRescanLoading] = useState(false);

    const openModal = useCallback(() => setShowEditMetadataModal(true), []);
    const closeModal = useCallback(() => setShowEditMetadataModal(false), []);

    if (!mangaid) return <p>Error: Manga ID is required.</p>;

    const {
        data: mangaData,
        isLoading: mangaDataLoading,
        error: mangaDataError,
    } = useApiQuery<MangaWithChapterCount>(['manga', mangaid], `/api/v1/mangas/${mangaid}`);

    const [page, setPage] = useState(0);
    const [limit, setLimit] = useState(DEFAULT_LIMIT);
    const offset = page * limit;

    const {
        data: chapterPage,
        isLoading: mangaChaptersLoading,
        error: mangaChaptersError,
        isFetching: mangaChaptersFetching,
    } = useApiQuery<ChapterPage>(
        ['mangaChapters', mangaid, { offset, limit }],
        `/api/v1/mangas/${mangaid}/chapters?offset=${offset}&limit=${limit}`,
        {
            // @ts-expect-error TypeScript doesn't know about the keepPreviousData option
            keepPreviousData: true,
        }
    );

    const mangaChapters: ChapterAttributesWithProgress[] = chapterPage?.items ?? [];
    const total = chapterPage?.total ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / limit));
    const pageCountOnSmallest = Math.max(1, Math.ceil(total / SMALLEST_LIMIT));
    const hasPrev = page > 0;
    const hasNext = page + 1 < pageCount;

    const { data: readingState } = useApiQuery<ReadingStateAttributes>(
        ['readingState', mangaid],
        `/api/v1/reading/readingState/${mangaid}`
    );

    const [groupVolumes, setGroupVolumes] = useState(
        localStorage.getItem('groupVolumes.' + mangaid) === 'true'
    );

    const enhancedReadingState: EnhancedReadingState | null =
        readingState && mangaChapters
            ? {
                  ...readingState,
                  current_page:
                      mangaChapters.find(
                          (chapter) => chapter.id === readingState.last_read_chapter_id
                      )?.current_page || 0,
              }
            : null;

    const handleRescan = async () => {
        setIsRescanLoading(true);
        try {
            const res = await fetch(`/api/v1/scans/mangas/${mangaid}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
            });
            if (!res.ok) throw new Error('Failed to trigger rescan');

            await queryClient.invalidateQueries({ queryKey: ['mangaChapters', mangaid] });
        } catch (err) {
            console.error(err);
        } finally {
            setIsRescanLoading(false);
        }
    };

    // Prefetch next page
    useEffect(() => {
        if (hasNext) {
            queryClient.prefetchQuery({
                queryKey: ['mangaChapters', mangaid, { offset: (page + 1) * limit, limit }],
                queryFn: () =>
                    fetch(
                        `/api/v1/mangas/${mangaid}/chapters?offset=${
                            (page + 1) * limit
                        }&limit=${limit}`
                    ).then((r) => r.json()),
            });
        }
    }, [hasNext, page, limit, mangaid, queryClient]);

    // Scroll to top when page changes
    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [page]);

    return (
        <Page title={mangaData ? mangaData.title : 'Loading Manga Details'}>
            <Header />
            <main>
                {mangaDataLoading && (
                    <LoadingDisplay message="Loading manga details..." className="py-9" />
                )}
                {mangaDataError && <ErrorDisplay error={mangaDataError} className="py-9" />}
                {mangaData && !mangaDataLoading && !mangaDataError && (
                    <>
                        <MangaDetailsDisplay
                            manga={mangaData}
                            readingState={enhancedReadingState || null}
                            showEditMetadataModal={openModal}
                            onRescanClick={handleRescan}
                            isRescanLoading={isRescanLoading}
                        />

                        {/* Divider + Group Volumes toggle */}
                        <div className="flex items-center gap-3">
                            <div className="grow h-0.5 my-6 bg-border rounded" />
                            <label className="label flex gap-3">
                                <input
                                    type="checkbox"
                                    role="switch"
                                    className="input"
                                    checked={groupVolumes}
                                    onChange={(e) => {
                                        setGroupVolumes(e.target.checked);
                                        localStorage.setItem(
                                            'groupVolumes.' + mangaid,
                                            e.target.checked.toString()
                                        );
                                    }}
                                />
                                Group Volumes
                            </label>
                        </div>

                        {pageCountOnSmallest > 1 && (
                            <PaginationControls
                                page={page}
                                pageCount={pageCount}
                                limit={limit}
                                total={total}
                                isFetching={!!mangaChaptersFetching}
                                onPrev={() => setPage((p) => Math.max(0, p - 1))}
                                onNext={() => setPage((p) => (hasNext ? p + 1 : p))}
                                onLimitChange={(newLimit) => {
                                    setPage(0);
                                    setLimit(newLimit);
                                }}
                                disabledPrev={!hasPrev}
                                disabledNext={!hasNext}
                            />
                        )}

                        <ChaptersDisplay
                            mangaId={mangaid}
                            chapters={mangaChapters}
                            isLoading={mangaChaptersLoading}
                            error={mangaChaptersError as any}
                            groupVolumes={groupVolumes}
                        />

                        {pageCountOnSmallest > 1 && (
                            <PaginationControls
                                page={page}
                                pageCount={pageCount}
                                limit={limit}
                                total={total}
                                isFetching={!!mangaChaptersFetching}
                                onPrev={() => setPage((p) => Math.max(0, p - 1))}
                                onNext={() => setPage((p) => (hasNext ? p + 1 : p))}
                                onLimitChange={(newLimit) => {
                                    setPage(0);
                                    setLimit(newLimit);
                                }}
                                disabledPrev={!hasPrev}
                                disabledNext={!hasNext}
                            />
                        )}

                        <EditMetaDataModal
                            manga={mangaData}
                            isOpen={showEditMetadataModal}
                            onClose={closeModal}
                        />
                    </>
                )}
            </main>
        </Page>
    );
};

export default MangaPage;
