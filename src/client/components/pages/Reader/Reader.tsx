import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import Page from '../Page';
import { useApiQuery } from '../../../hooks/rq';
import { ReaderData } from '../../../../common/interfaces/ReaderData';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { useEffect, useRef, useState } from 'react';
import { ReadingDirection } from '../../../../common/interfaces/MangaAttributes';
import {
    ArrowBigLeft,
    ArrowBigLeftDash,
    ArrowBigRight,
    ArrowBigRightDash,
    ArrowLeft,
    Keyboard,
    Maximize,
    Minimize,
} from 'lucide-react';
import KeyboardShortcutsModal from './KeyboardShortcutsModal';
import VerticalReader from './VerticalReader';
import HorizontalReader from './HorizontalReader';

const Reader = () => {
    const { t } = useTranslation(['reader']);

    const mainRef = useRef<HTMLElement>(null);

    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const comingFrom = searchParams.get('from') || 'home';
    const startPageParam = searchParams.get('startPage');
    const initialPage =
        startPageParam && !isNaN(Number(startPageParam))
            ? Math.max(Number(startPageParam) - 1, 0)
            : 0;

    const { chapterid } = useParams<{ chapterid: string }>();
    const navigate = useNavigate();
    const [readingDirection, setReadingDirection] = useState<ReadingDirection>('rtl');
    const [showMenu, setShowMenu] = useState<boolean>(true);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false);

    const [currentPage, setCurrentPage] = useState<number>(initialPage);

    const SAVE_INTERVAL = 5_000; // save every 5 seconds
    const lastSentPageRef = useRef<number>(initialPage);
    const pendingPageRef = useRef<number | null>(null);

    const {
        data: readerData,
        isLoading: isLoadingReaderData,
        error: readerDataError,
    } = useApiQuery<ReaderData>(
        ['readerdata', chapterid],
        '/api/v1/chapters/' + chapterid + '/readerdata'
    );

    // Keep session alive by refreshing every 2 minutes
    useEffect(() => {
        const interval = setInterval(
            async () => {
                try {
                    await fetch('/auth/refresh', { method: 'POST', credentials: 'include' });
                    console.log('Session refreshed.');
                } catch (err) {
                    console.error('Failed to refresh session:', err);
                }
            },
            1000 * 60 * 2
        );

        return () => clearInterval(interval);
    }, []);

    // Update reading state (what chapter a user has read last)
    useEffect(() => {
        if (!readerData) return;
        const updateReadingState = async () => {
            try {
                await fetch('/api/v1/reading/readingState', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        mangaId: readerData.manga.id,
                        lastReadChapterId: readerData.chapter.id,
                    }),
                });
            } catch (err) {
                console.error('Failed to update reading state:', err);
            }
        };
        updateReadingState();
    }, [readerData]);

    useEffect(() => {
        if (currentPage !== lastSentPageRef.current) {
            pendingPageRef.current = currentPage;
        }
    }, [currentPage]);

    // Delete reading state when reaching the last page and update current page
    useEffect(() => {
        if (!readerData) return;

        if (currentPage === readerData.chapter.total_pages - 1) {
            const deleteReadingState = async () => {
                try {
                    await fetch(`/api/v1/reading/readingState/${readerData.manga.id}`, {
                        method: 'DELETE',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        credentials: 'include',
                    });
                    console.log('Reading state cleared.');
                } catch (err) {
                    console.error('Failed to delete reading state:', err);
                }
            };
            deleteReadingState();

            if (
                pendingPageRef.current !== null &&
                pendingPageRef.current !== lastSentPageRef.current
            ) {
                const pageToSend = pendingPageRef.current;
                fetch(`/api/v1/reading/chapterProgress`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        chapterId: readerData.chapter.id,
                        currentPage: pageToSend + 1,
                    }),
                })
                    .then(() => {
                        lastSentPageRef.current = pageToSend;
                        pendingPageRef.current = null;
                        console.log(
                            `Chapter progress updated: ${readerData.chapter.id}, Page: ${pageToSend + 1}`
                        );
                    })
                    .catch((err) => console.error('Failed to update chapter progress:', err));
            }
        }
    }, [currentPage, readerData]);

    useEffect(() => {
        if (!readerData) return;

        const interval = setInterval(() => {
            if (
                pendingPageRef.current !== null &&
                pendingPageRef.current !== lastSentPageRef.current
            ) {
                const pageToSend = pendingPageRef.current;
                fetch(`/api/v1/reading/chapterProgress`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        chapterId: readerData.chapter.id,
                        currentPage: pageToSend + 1,
                    }),
                })
                    .then(() => {
                        lastSentPageRef.current = pageToSend;
                        pendingPageRef.current = null;
                        console.log(
                            `Chapter progress updated: ${readerData.chapter.id}, Page: ${pageToSend + 1}`
                        );
                    })
                    .catch((err) => console.error('Failed to update chapter progress:', err));
            }
        }, SAVE_INTERVAL);

        return () => clearInterval(interval);
    }, [readerData]);

    // Update reading state on page leave using beacon
    useEffect(() => {
        if (!readerData) return;

        const handleBeforeUnload = () => {
            const pageToSend = pendingPageRef.current ?? lastSentPageRef.current;

            if (currentPage === readerData.chapter.total_pages - 1) {
                navigator.sendBeacon(`/api/v1/reading/readingState/${readerData.manga.id}`, null);
            } else {
                const body = JSON.stringify({
                    chapterId: readerData.chapter.id,
                    currentPage: pageToSend + 1,
                });
                const blob = new Blob([body], { type: 'application/json' });
                navigator.sendBeacon(`/api/v1/reading/chapterProgress`, blob);
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [readerData, currentPage]);

    const closeReader = () => {
        if (comingFrom === 'manga' && readerData) {
            navigate(`/manga/${readerData.manga.id}`);
        } else navigate('/');
    };

    const toggleFullscreen = () => {
        if (!mainRef.current) return;

        if (!document.fullscreenElement) {
            mainRef.current.requestFullscreen().catch((err) => {
                console.error('Failed to enter fullscreen:', err);
            });
        } else {
            document.exitFullscreen().catch((err) => {
                console.error('Failed to exit fullscreen:', err);
            });
        }
    };

    const goPrev = () => {
        setCurrentPage((prev) => Math.max(0, prev - 1));
    };

    const goNext = () => {
        if (!readerData) return;
        setCurrentPage((prev) => Math.min(readerData.chapter.total_pages - 1, prev + 1));
    };

    const goToStart = () => {
        setCurrentPage(0);
    };

    const goToEnd = () => {
        if (!readerData) return;
        setCurrentPage(readerData.chapter.total_pages - 1);
    };

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };

        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        };
    }, []);

    if (!chapterid) return <div>Chapter id is required</div>;
    if (isLoadingReaderData)
        return (
            <Page title={t('reader:loading')}>
                <main className="h-full-safe flex items-center justify-center">
                    <LoadingDisplay message={t('reader:loading_chapter')} />
                </main>
            </Page>
        );
    if (readerDataError) return <p>Error: {readerDataError?.message}</p>;
    if (!readerData) return <p>Error: Chapter or Manga data not found.</p>;

    const NextIcon = readingDirection === 'rtl' ? ArrowBigLeft : ArrowBigRight;
    const PrevIcon = readingDirection === 'rtl' ? ArrowBigRight : ArrowBigLeft;
    const SkipStartIcon = readingDirection === 'rtl' ? ArrowBigRightDash : ArrowBigLeftDash;
    const SkipEndIcon = readingDirection === 'rtl' ? ArrowBigLeftDash : ArrowBigRightDash;

    return (
        <Page
            title={t('reader:title', {
                title: readerData.manga.title,
                volume: readerData.chapter.volume_number,
                chapter: readerData.chapter.chapter_number,
            })}
        >
            <main ref={mainRef} className="overflow-hidden absolute inset-0">
                {/* <div className="h-screen flex items-center justify-center p-2">
                    <button onClick={() => setShowMenu((prev) => !prev)}>
                        {showMenu ? 'Hide menu' : 'Show menu'}
                    </button>
                </div> */}
                {showMenu && (
                    <>
                        <div className="fixed top-0 left-0 w-full p-4 reader-pt-safe z-100 bg-background/35 backdrop-blur-xl border-b flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <button className="btn-icon-ghost" onClick={closeReader}>
                                    <ArrowLeft className="h-5 w-5" />
                                </button>
                                <h1>
                                    {t('reader:title', {
                                        title: readerData.manga.title,
                                        volume: readerData.chapter.volume_number,
                                        chapter: readerData.chapter.chapter_number,
                                    })}
                                </h1>
                            </div>
                            <div className="flex items-center gap-3">
                                <select
                                    className="select"
                                    value={readingDirection}
                                    onChange={(e) =>
                                        setReadingDirection(e.target.value as ReadingDirection)
                                    }
                                >
                                    <option value="rtl">{t('reader:rtl_long')}</option>
                                    <option value="ltr">{t('reader:ltr_long')}</option>
                                    <option value="vertical">{t('reader:vertical_long')}</option>
                                </select>

                                <button
                                    className="hidden md:inline btn-outline bg-transparent border"
                                    title={t('reader:keyboard_shortcuts')}
                                    onClick={() => setShowKeyboardShortcuts(true)}
                                >
                                    <Keyboard />
                                </button>

                                <button
                                    className="hidden md:inline btn-outline bg-transparent border"
                                    onClick={toggleFullscreen}
                                    title={t('reader:fullscreen')}
                                >
                                    {isFullscreen ? (
                                        <Minimize className="h-5 w-5" />
                                    ) : (
                                        <Maximize className="h-5 w-5" />
                                    )}
                                </button>
                            </div>
                        </div>
                        {readingDirection === 'rtl' ? (
                            // RTL order: End | Next | Page | Prev | Start
                            <div className="fixed bottom-0 left-0 w-full px-4 py-2 reader-pb-safe z-100 bg-background/35 backdrop-blur-xl border-t flex items-center justify-center gap-5 md:gap-15">
                                <button
                                    title={t('reader:go_to_end', 'Skip to End')}
                                    onClick={goToEnd}
                                    className="md:mr-7 btn-ghost"
                                >
                                    <SkipEndIcon />
                                </button>

                                <button
                                    title={t('reader:go_to_next')}
                                    onClick={goNext}
                                    className="btn-ghost"
                                >
                                    <NextIcon />
                                </button>

                                <span>
                                    {t('reader:page', {
                                        current: currentPage + 1,
                                        total: readerData.chapter.total_pages,
                                    })}
                                </span>

                                <button
                                    title={t('reader:go_to_previous')}
                                    onClick={goPrev}
                                    className="btn-ghost"
                                >
                                    <PrevIcon />
                                </button>

                                <button
                                    title={t('reader:go_to_start', 'Skip to Beginning')}
                                    onClick={goToStart}
                                    className="md:ml-7 btn-ghost"
                                >
                                    <SkipStartIcon />
                                </button>
                            </div>
                        ) : readingDirection === 'ltr' ? (
                            // LTR order: Start | Prev | Page | Next | End
                            <div className="fixed bottom-0 left-0 w-full px-4 py-2 reader-pb-safe z-100 bg-secondary flex items-center justify-center gap-5 md:gap-15">
                                <button
                                    title={t('reader:go_to_start', 'Skip to Beginning')}
                                    onClick={goToStart}
                                    className="md:mr-7 btn-ghost"
                                >
                                    <SkipStartIcon />
                                </button>

                                <button
                                    title={t('reader:go_to_previous')}
                                    onClick={goPrev}
                                    className="btn-ghost"
                                >
                                    <PrevIcon />
                                </button>

                                <span>
                                    {t('reader:page', {
                                        current: currentPage + 1,
                                        total: readerData.chapter.total_pages,
                                    })}
                                </span>

                                <button
                                    title={t('reader:go_to_next')}
                                    onClick={goNext}
                                    className="btn-ghost"
                                >
                                    <NextIcon />
                                </button>

                                <button
                                    title={t('reader:go_to_end', 'Skip to End')}
                                    onClick={goToEnd}
                                    className="md:ml-7 btn-ghost"
                                >
                                    <SkipEndIcon />
                                </button>
                            </div>
                        ) : null}
                    </>
                )}

                {readingDirection === 'vertical' ? (
                    <VerticalReader
                        chapterId={chapterid}
                        readerData={readerData}
                        currentPage={currentPage}
                        setCurrentPage={setCurrentPage}
                        initialPage={initialPage}
                        toggleMenu={() => setShowMenu((prev) => !prev)}
                    />
                ) : (
                    <HorizontalReader
                        chapterId={chapterid}
                        readerData={readerData}
                        currentPage={currentPage}
                        setCurrentPage={setCurrentPage}
                        initialPage={initialPage}
                        readingDirection={readingDirection}
                        toggleMenu={() => setShowMenu((prev) => !prev)}
                        closeReader={closeReader}
                        toggleFullscreen={toggleFullscreen}
                    />
                )}

                <KeyboardShortcutsModal
                    isOpen={showKeyboardShortcuts}
                    onClose={() => setShowKeyboardShortcuts(false)}
                    shortcuts={[
                        {
                            key: '← / A',
                            description:
                                readingDirection === 'rtl'
                                    ? t('reader:next_page')
                                    : t('reader:previous_page'),
                        },
                        {
                            key: '→ / D',
                            description:
                                readingDirection === 'rtl'
                                    ? t('reader:previous_page')
                                    : t('reader:next_page'),
                        },
                        { key: 'PgUp', description: t('reader:go_to_previous') },
                        { key: 'PgDn', description: t('reader:go_to_next') },
                        { key: 'Home', description: t('reader:go_to_start') },
                        { key: 'End', description: t('reader:go_to_end') },
                        { key: 'M', description: t('reader:toggle_menu') },
                        { key: 'Esc', description: t('reader:toggle_menu_esc') },
                        { key: 'F', description: t('reader:fullscreen') },
                    ]}
                />
            </main>
        </Page>
    );
};

export default Reader;
