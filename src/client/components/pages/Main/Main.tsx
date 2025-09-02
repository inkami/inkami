import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import Header from '../../layout/Header';
import MangasDisplay from './MangasDisplay';
import { useState } from 'react';
import SortPopover from './SortPopover';
import FilterPopover from './FilterPopover';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { CircleQuestionMark, Glasses, Library } from 'lucide-react';
import Page from '../Page';
import { ContinueReadingData } from '../../../../common/interfaces/ContinueReadingData';
import ContinueReadingSection from './ContinueReadingSection';
import { useApiQuery } from '../../../hooks/rq';
import { useTranslation } from 'react-i18next';

function Main() {
    const { t } = useTranslation(['main']);

    const { data, isLoading, error } = useApiQuery<MangaWithChapterCount[]>(
        ['mangas'],
        '/api/v1/mangas'
    );

    const {
        data: continueData,
        isLoading: continueLoading,
        error: continueError,
    } = useApiQuery<ContinueReadingData[]>(['continueReading'], '/api/v1/reading/continueReading');

    const [status, setStatus] = useState('all');
    const [sortBy, setSortBy] = useState('title');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    const displayedMangas =
        data
            ?.filter((manga) => {
                if (status === 'all') return true;
                if (status === 'completed') return manga.status === 'completed';
                if (status === 'ongoing') return manga.status === 'ongoing';
                if (status === 'hiatus') return manga.status === 'hiatus';
                if (status === 'cancelled') return manga.status === 'cancelled';
                return false;
            })
            ?.sort((a, b) => {
                if (sortBy === 'title') {
                    return sortOrder === 'asc'
                        ? a.title.localeCompare(b.title)
                        : b.title.localeCompare(a.title);
                } else if (sortBy === 'chapterCount') {
                    return sortOrder === 'asc'
                        ? a.chapterCount - b.chapterCount
                        : b.chapterCount - a.chapterCount;
                } else if (sortBy === 'lastUpdated') {
                    const lastBUpdate: Date = new Date(b.updated_at ?? b.created_at ?? new Date(0));
                    const lastAUpdate: Date = new Date(a.updated_at ?? a.created_at ?? new Date(0));
                    return sortOrder === 'asc'
                        ? lastAUpdate.getTime() - lastBUpdate.getTime()
                        : lastBUpdate.getTime() - lastAUpdate.getTime();
                }
                return 0;
            }) || [];

    return (
        <Page title="Inkami">
            <Header />
            <main>
                <section className="mb-9">
                    <header className="mb-4 flex justify-between items-center pb-3 border-b-2 divider-color">
                        <h2 className="flex items-center gap-3 text-2xl font-bold">
                            <Glasses className="h-7 w-7" />
                            {t('main:continue_reading_title')}
                        </h2>
                    </header>
                    {continueLoading && !continueError && (
                        <LoadingDisplay message={t('main:loading_chapters')} />
                    )}
                    {!continueLoading && continueError && <ErrorDisplay error={continueError} />}
                    {!continueLoading &&
                        !continueError &&
                        (!continueData || continueData.length === 0) && (
                            <ErrorDisplay
                                error={t('main:continue_no_chapters')}
                                icon={<CircleQuestionMark className="h-9 w-9" />}
                            />
                        )}
                    {!continueLoading &&
                        !continueError &&
                        continueData &&
                        continueData.length > 0 && <ContinueReadingSection data={continueData} />}
                </section>
                <section className="mb-9">
                    <header className="mb-4 flex justify-between items-center pb-3 border-b-2 divider-color">
                        <h2 className="flex items-center gap-3 text-2xl font-bold">
                            <Library className="h-7 w-7" />
                            {t('main:library_title')}
                        </h2>

                        <div className="flex items-center gap-2">
                            <FilterPopover filterBy={status} setFilterBy={setStatus} />
                            <SortPopover
                                sortBy={sortBy}
                                setSortBy={setSortBy}
                                sortOrder={sortOrder}
                                setSortOrder={setSortOrder}
                            />
                        </div>
                    </header>
                    {isLoading && !error && <LoadingDisplay message={t('main:loading_mangas')} />}
                    {!isLoading && error && <ErrorDisplay error={error} />}
                    {!isLoading && !error && (!data || data.length === 0) && (
                        <ErrorDisplay
                            error={t('main:library_no_mangas')}
                            icon={<CircleQuestionMark className="h-9 w-9" />}
                        />
                    )}
                    {!isLoading && !error && data && data.length > 0 && (
                        <MangasDisplay mangas={displayedMangas} />
                    )}
                </section>
            </main>
        </Page>
    );
}

export default Main;
