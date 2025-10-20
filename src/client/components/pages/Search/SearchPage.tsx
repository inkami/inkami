import { useEffect, useState } from 'react';
import Header from '../../layout/Header';
import Page from '../Page';
import { useApiQuery } from '../../../hooks/rq';
import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { CircleQuestionMark, Delete, Search } from 'lucide-react';
import { Link } from 'react-router';
import MangaCover from '../../common/MangaCover';
import { useTranslation } from 'react-i18next';
import useDebounce from '../../../hooks/useDebounce';
import { useNavigate } from 'react-router';
import FilterPopover from '../../common/FilterPopover';
import SortPopover from '../../common/SortPopover';

const SearchPage = () => {
    const navigate = useNavigate();

    const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
    const [contentRatingFilter, setContentRatingFilter] = useState<string | undefined>(undefined);
    const [nsfwFilter, setNsfwFilter] = useState<boolean | undefined>(undefined);
    const [languageFilter, setLanguageFilter] = useState<string | undefined>(undefined);
    const [artistFilter, setArtistFilter] = useState<string | undefined>(undefined);
    const [authorFilter, setAuthorFilter] = useState<string | undefined>(undefined);

    const [sortBy, setSortBy] = useState('score');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

    const urlQuery = new URLSearchParams(window.location.search).get('q') || '';
    const [initialQuery] = useState(urlQuery);

    const { t } = useTranslation(['main', 'search']);
    const [query, setQuery] = useState<string>(initialQuery);
    const debouncedQuery = useDebounce(query, 300);

    const { data, isLoading, error } = useApiQuery<{ items: MangaWithChapterCount[] }>(
        debouncedQuery
            ? [
                  'searchMangas',
                  {
                      q: debouncedQuery,
                      sortBy: sortBy,
                      sortOrder: sortOrder,
                      status: statusFilter,
                      content_rating: contentRatingFilter,
                      nsfw: nsfwFilter,
                      language: languageFilter,
                      artist: artistFilter,
                      author: authorFilter,
                  },
              ]
            : [
                  'mangas',
                  {
                      sortBy: sortBy === 'score' ? 'title' : sortBy,
                      sortOrder: sortOrder,
                      status: statusFilter,
                      content_rating: contentRatingFilter,
                      nsfw: nsfwFilter,
                      language: languageFilter,
                      artist: artistFilter,
                      author: authorFilter,
                  },
              ],
        debouncedQuery ? '/api/v1/mangas/search' : '/api/v1/mangas'
    );

    useEffect(() => {
        if (debouncedQuery) {
            navigate(`?q=${encodeURIComponent(debouncedQuery)}`, { replace: true });
        } else {
            navigate('', { replace: true });
        }
    }, [debouncedQuery, navigate]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [debouncedQuery]);

    return (
        <Page title="Search">
            <Header />
            <main className="mb-6">
                <h1 className="flex items-center gap-3 text-2xl font-bold mb-6">
                    {debouncedQuery ? (
                        <>
                            <Search />
                            {t('search:results_for_title', { query: debouncedQuery })}
                        </>
                    ) : (
                        <>
                            <Search />
                            {t('search:default_title')}
                        </>
                    )}
                </h1>
                <div className="flex gap-3 mb-6">
                    <input
                        className="input"
                        type="text"
                        placeholder={t('search:search_placeholder')}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        autoFocus
                    />
                    <button
                        className="btn-secondary"
                        onClick={() => setQuery('')}
                        disabled={!debouncedQuery}
                    >
                        <Delete />
                    </button>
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
                        allowSortByScore={true}
                    />
                </div>

                <div className="results">
                    {isLoading && !error && <LoadingDisplay message={t('search:searching')} />}
                    {error && !isLoading && <ErrorDisplay error={error} />}
                    {!isLoading && !error && (!data || data.items.length === 0) && (
                        <ErrorDisplay
                            error={t('search:no_results')}
                            icon={<CircleQuestionMark className="h-9 w-9" />}
                        />
                    )}
                    {data && !isLoading && !error && data.items.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                            {data.items.map((manga) => (
                                <Link
                                    key={manga.id}
                                    className="flex flex-col items-center group"
                                    to={`/manga/${manga.id}`}
                                >
                                    <div
                                        className="relative w-full aspect-[2/3] overflow-hidden rounded-md mb-2 
                                       border-2 border-transparent group-hover:border-border 
                                       transition-colors duration-100"
                                    >
                                        <MangaCover
                                            manga={manga}
                                            className="transition-transform duration-300 ease-out group-hover:scale-105 h-full w-full"
                                        />

                                        <div className="absolute inset-0 bg-accent animate-pulse rounded-md -z-10"></div>
                                    </div>
                                    <span className="text-center font-semibold line-clamp-1">
                                        {manga.display_title || manga.title}
                                    </span>
                                    <span className="text-sm text-muted-foreground line-clamp-1">
                                        {manga.chapterCount > 0
                                            ? manga.chapterCount > 1
                                                ? t('main:chapter_count_plural', {
                                                      count: manga.chapterCount,
                                                  })
                                                : t('main:chapter_count', {
                                                      count: manga.chapterCount,
                                                  })
                                            : t('main:no_chapters')}
                                    </span>
                                </Link>
                            ))}
                        </div>
                    )}
                </div>
            </main>
        </Page>
    );
};

export default SearchPage;
