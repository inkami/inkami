import { useParams } from 'react-router';
import Header from '../../layout/Header';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import ChaptersDisplay from './ChaptersDisplay';
import { ChapterAttributesWithProgress } from '../../../../common/interfaces/ChapterAttributes';
import MangaDetailsDisplay, { EnhancedReadingState } from './MangaDetailsDisplay';
import { useCallback, useState } from 'react';
import EditMetaDataModal from './EditMetaDataModal';
import { ReadingStateAttributes } from '../../../../common/interfaces/ReadingStateAttributes';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import Page from '../Page';
import { useApiQuery } from '../../../hooks/rq';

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
    } = useApiQuery<MangaWithChapterCount>(['manga', mangaid], '/api/mangas/' + mangaid);

    const {
        data: mangaChapters,
        isLoading: mangaChaptersLoading,
        error: mangaChaptersError,
    } = useApiQuery<ChapterAttributesWithProgress[]>(
        ['mangaChapters', mangaid],
        '/api/mangas/' + mangaid + '/chapters'
    );

    const { data: readingState } = useApiQuery<ReadingStateAttributes>(
        ['readingState', mangaid],
        `/api/reading/readingState/${mangaid}`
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
            const res = await fetch(`/api/scans/mangas/${mangaid}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
            });

            if (!res.ok) throw new Error('Failed to trigger rescan');

            await queryClient.invalidateQueries({
                queryKey: ['mangaChapters', mangaid],
            });
        } catch (err) {
            console.error(err);
        } finally {
            setIsRescanLoading(false);
        }
    };

    console.log('Manga data:', mangaData);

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
                        <div className="flex items-center gap-3">
                            <div className="grow h-0.5 my-9 bg-border rounded" />
                            <label className="label flex gap-3">
                                <input
                                    type="checkbox"
                                    name="switch"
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
                        <ChaptersDisplay
                            mangaId={mangaid}
                            chapters={mangaChapters || []}
                            isLoading={mangaChaptersLoading}
                            error={mangaChaptersError}
                            groupVolumes={groupVolumes}
                        />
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
