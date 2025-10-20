import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import Header from '../../layout/Header';
import MangasDisplay from './MangasDisplay';
import { useState } from 'react';
import SortPopover from '../../common/SortPopover';
import FilterPopover from '../../common/FilterPopover';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { Bookmark, BookOpenText, CircleQuestionMark, Library, Search } from 'lucide-react';
import Page from '../Page';
import { ContinueReadingData } from '../../../../common/interfaces/ContinueReadingData';
import ContinueReadingSection from './ContinueReadingSection';
import { useApiQuery } from '../../../hooks/rq';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ReadingListMangaAttributes } from '../../../../common/interfaces/ReadingListAttributes';

function Main() {
    const { t } = useTranslation(['main']);

    const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
    const [contentRatingFilter, setContentRatingFilter] = useState<string | undefined>(undefined);
    const [nsfwFilter, setNsfwFilter] = useState<boolean | undefined>(undefined);
    const [languageFilter, setLanguageFilter] = useState<string | undefined>(undefined);
    const [artistFilter, setArtistFilter] = useState<string | undefined>(undefined);
    const [authorFilter, setAuthorFilter] = useState<string | undefined>(undefined);

    const [sortBy, setSortBy] = useState('title');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    const { data, isLoading, error } = useApiQuery<{ items: MangaWithChapterCount[] }>(
        [
            'mangas',
            {
                sortBy,
                sortOrder,
                status: statusFilter,
                content_rating: contentRatingFilter,
                nsfw: nsfwFilter,
                language: languageFilter,
                artist: artistFilter,
                author: authorFilter,
            },
        ],
        '/api/v1/mangas'
    );

    const {
        data: continueData,
        isLoading: continueLoading,
        error: continueError,
    } = useApiQuery<ContinueReadingData[]>(['continueReading'], '/api/v1/reading/continueReading');

    const {
        data: readingListData,
        isLoading: readingListLoading,
        error: readingListError,
    } = useApiQuery<ReadingListMangaAttributes[]>(['readingLists'], '/api/v1/readinglists');

    return (
        <Page title="Inkami">
            <Header />
            <main className="mb-6">
                {!continueLoading && !continueError && continueData && continueData.length > 0 && (
                    <section className="mb-9">
                        <header className="mb-4 flex justify-between items-center pb-3 border-b-2 divider-color">
                            <h2 className="flex items-center gap-3 text-2xl font-bold">
                                <BookOpenText className="h-7 w-7" />
                                {t('main:continue_reading_title')}
                            </h2>
                        </header>
                        <ContinueReadingSection data={continueData} />
                    </section>
                )}
                {!readingListLoading &&
                    !readingListError &&
                    readingListData &&
                    readingListData.length > 0 && (
                        <section className="mb-9">
                            <header className="mb-4 flex justify-between items-center pb-3 border-b-2 divider-color">
                                <h2 className="flex items-center gap-3 text-2xl font-bold">
                                    <Bookmark className="h-7 w-7" />
                                    {t('main:reading_list_title')}
                                </h2>
                            </header>
                            <MangasDisplay mangas={readingListData} />
                        </section>
                    )}
                <section>
                    <header className="mb-4 flex justify-between items-center pb-3 border-b-2 divider-color">
                        <h2 className="flex items-center gap-3 text-2xl font-bold">
                            <Library className="h-7 w-7" />
                            {t('main:library_title')}
                        </h2>

                        <div className="flex items-center gap-2">
                            <Link className="btn-secondary" to={'/search'}>
                                <Search />
                                {t('main:library_search_button')}
                            </Link>
                            <FilterPopover
                                filters={{
                                    status: statusFilter,
                                    setStatus: setStatusFilter,
                                    content_rating: contentRatingFilter,
                                    setContentRating: setContentRatingFilter,
                                    nsfw: nsfwFilter,
                                    setNsfw: setNsfwFilter,
                                    language: languageFilter,
                                    setLanguage: setLanguageFilter,
                                    artist: artistFilter,
                                    setArtist: setArtistFilter,
                                    author: authorFilter,
                                    setAuthor: setAuthorFilter,
                                }}
                            />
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
                    {!isLoading && !error && (!data || data.items.length === 0) && (
                        <ErrorDisplay
                            error={t(
                                statusFilter ||
                                    contentRatingFilter ||
                                    nsfwFilter !== undefined ||
                                    languageFilter ||
                                    artistFilter ||
                                    authorFilter
                                    ? 'main:library_no_mangas_filter'
                                    : 'main:library_no_mangas'
                            )}
                            icon={<CircleQuestionMark className="h-9 w-9" />}
                        />
                    )}
                    {!isLoading && !error && data && data.items.length > 0 && (
                        <MangasDisplay mangas={data.items} />
                    )}
                </section>
            </main>
        </Page>
    );
}

export default Main;
