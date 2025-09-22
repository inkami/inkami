import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import Header from '../../layout/Header';
import MangasDisplay from './MangasDisplay';
import { useState } from 'react';
import SortPopover from './SortPopover';
import FilterPopover from './FilterPopover';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { CircleQuestionMark, Glasses, Library, Search } from 'lucide-react';
import Page from '../Page';
import { ContinueReadingData } from '../../../../common/interfaces/ContinueReadingData';
import ContinueReadingSection from './ContinueReadingSection';
import { useApiQuery } from '../../../hooks/rq';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import Footer from '../../layout/Footer';

function Main() {
    const { t } = useTranslation(['main']);

    const [status, setStatus] = useState('all');
    const [sortBy, setSortBy] = useState('title');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    const { data, isLoading, error } = useApiQuery<MangaWithChapterCount[]>(
        ['mangas', { sortBy, sortOrder }],
        '/api/v1/mangas'
    );

    const {
        data: continueData,
        isLoading: continueLoading,
        error: continueError,
    } = useApiQuery<ContinueReadingData[]>(['continueReading'], '/api/v1/reading/continueReading');

    const displayedMangas =
        data?.filter((manga) => {
            if (status === 'all') return true;
            if (status === 'completed') return manga.status === 'completed';
            if (status === 'ongoing') return manga.status === 'ongoing';
            if (status === 'hiatus') return manga.status === 'hiatus';
            if (status === 'cancelled') return manga.status === 'cancelled';
            return false;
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
                <section>
                    <header className="mb-4 flex justify-between items-center pb-3 border-b-2 divider-color">
                        <h2 className="flex items-center gap-3 text-2xl font-bold">
                            <Library className="h-7 w-7" />
                            {t('main:library_title')}
                        </h2>

                        <div className="flex items-center gap-2">
                            <Link className="btn-outline" to={'/search'}>
                                <Search />
                                {t('main:library_search_button')}
                            </Link>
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
            <Footer />
        </Page>
    );
}

export default Main;
