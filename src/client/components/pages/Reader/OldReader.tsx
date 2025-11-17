import { useEffect, useState, FC, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ReaderData } from '../../../../common/interfaces/ReaderData.js';
import {
    ArrowBigLeft,
    ArrowBigLeftDash,
    ArrowBigRight,
    ArrowBigRightDash,
    ArrowLeft,
    CircleArrowRight,
    Keyboard,
    Maximize,
    Minimize,
} from 'lucide-react';
import Page from '../Page.js';
import { useApiQuery } from '../../../hooks/rq.js';
import { useTranslation } from 'react-i18next';
import { LoadingDisplay } from '../../common/LoadingDisplay.js';
import { ReadingDirection } from '../../../../common/interfaces/MangaAttributes.js';
import KeyboardShortcutsModal from './KeyboardShortcutsModal.js';
import './reader.css';
import { UserSettings } from '../../../../server/services/UserSettingsService.js';

interface MangaPage {
    page: number;
    url: string;
}

const Reader: FC = () => {
    const { t } = useTranslation(['reader']);

    const { chapterid } = useParams<{ chapterid: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const mainRef = useRef<HTMLElement>(null);
    const queryClient = useQueryClient();

    const searchParams = new URLSearchParams(location.search);
    const startPageParam = searchParams.get('startPage');
    const initialPage = startPageParam ? Math.max(Number(startPageParam) - 1, 0) : 0;

    const comingFrom = searchParams.get('from');

    const SAVE_INTERVAL = 5_000; // save every 5 seconds
    const lastSentPageRef = useRef<number>(initialPage);
    const pendingPageRef = useRef<number | null>(null);
    const [currentPage, setCurrentPage] = useState<number>(initialPage);
    const [visiblePages, setVisiblePages] = useState<MangaPage[]>([]);
    const [showMenu, setShowMenu] = useState<boolean>(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [cursorVisible, setCursorVisible] = useState(true);
    const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false);
    const [readingDirection, setReadingDirection] = useState<ReadingDirection>('rtl');
    const [navDir, setNavDir] = useState<'left' | 'right' | null>(null);
    const [prevPage, setPrevPage] = useState<number>(initialPage);
    const [imageFilter, setImageFilter] = useState<string>('');

    const { data, isLoading, error } = useApiQuery<ReaderData>(
        ['readerdata', chapterid],
        '/api/v1/chapters/' + chapterid + '/readerdata'
    );

    const { data: userSettings } = useApiQuery<UserSettings>(
        ['usersettings'],
        '/api/v1/usersettings'
    );

    const PAGE_BUFFER = 3;

    const closeReader = () => {
        if (comingFrom === 'manga' && data) {
            navigate(`/manga/${data.manga.id}`);
        } else navigate('/');
    };

    const getPhysicalDir = (delta: 1 | -1): 'left' | 'right' => {
        if (readingDirection === 'rtl') return delta > 0 ? 'right' : 'left';
        return delta > 0 ? 'left' : 'right';
    };

    const openKeyboardShortcuts = () => setShowKeyboardShortcuts(true);
    const closeKeyboardShortcuts = () => setShowKeyboardShortcuts(false);

    useEffect(() => {
        if (data?.manga?.reading_direction) {
            setReadingDirection(data.manga.reading_direction);
        }
    }, [data]);

    useEffect(() => {
        const sp = new URLSearchParams(location.search);
        const spStart = sp.get('startPage');
        const newInitial = spStart ? Math.max(Number(spStart) - 1, 0) : 0;

        setCurrentPage(newInitial);
        setPrevPage(newInitial);
        setNavDir(null);

        lastSentPageRef.current = newInitial;
        pendingPageRef.current = null;
    }, [chapterid, location.search]);

    // Update reading state (what chapter a user has read last)
    useEffect(() => {
        if (!data) return;
        const updateReadingState = async () => {
            try {
                console.log(
                    `Updating reading state: ${data.manga.id}, Chapter: ${data.chapter.id}`
                );
                await fetch('/api/v1/reading/readingState', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        mangaId: data.manga.id,
                        lastReadChapterId: data.chapter.id,
                    }),
                });
                console.log(`Reading state updated: ${data.manga.id}, Chapter: ${data.chapter.id}`);
            } catch (err) {
                console.error('Failed to update reading state:', err);
            }
        };
        updateReadingState();

        queryClient.invalidateQueries({
            queryKey: ['continueReading'],
        });
    }, [data, queryClient]);

    useEffect(() => {
        if (currentPage !== lastSentPageRef.current) {
            pendingPageRef.current = currentPage;
        }
    }, [currentPage]);

    // Delete reading state when reaching the last page and update current page
    useEffect(() => {
        if (!data) return;

        if (currentPage === data.chapter.total_pages - 1) {
            const deleteReadingState = async () => {
                try {
                    await fetch(`/api/v1/reading/readingState/${data.manga.id}`, {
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
                        chapterId: data.chapter.id,
                        currentPage: pageToSend + 1,
                    }),
                })
                    .then(() => {
                        lastSentPageRef.current = pageToSend;
                        pendingPageRef.current = null;
                        console.log(
                            `Chapter progress updated: ${data.chapter.id}, Page: ${pageToSend + 1}`
                        );
                    })
                    .catch((err) => console.error('Failed to update chapter progress:', err));
            }
        }
    }, [currentPage, data]);

    useEffect(() => {
        if (!data) return;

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
                        chapterId: data.chapter.id,
                        currentPage: pageToSend + 1,
                    }),
                })
                    .then(() => {
                        lastSentPageRef.current = pageToSend;
                        pendingPageRef.current = null;
                        console.log(
                            `Chapter progress updated: ${data.chapter.id}, Page: ${pageToSend + 1}`
                        );
                    })
                    .catch((err) => console.error('Failed to update chapter progress:', err));
            }
        }, SAVE_INTERVAL);

        return () => clearInterval(interval);
    }, [data]);

    // Update reading state on page leave using beacon
    useEffect(() => {
        if (!data) return;

        const handleBeforeUnload = () => {
            const pageToSend = pendingPageRef.current ?? lastSentPageRef.current;

            if (currentPage === data.chapter.total_pages - 1) {
                navigator.sendBeacon(`/api/v1/reading/readingState/${data.manga.id}`, null);
            } else {
                const body = JSON.stringify({
                    chapterId: data.chapter.id,
                    currentPage: pageToSend + 1,
                });
                const blob = new Blob([body], { type: 'application/json' });
                navigator.sendBeacon(`/api/v1/reading/chapterProgress`, blob);
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [data, currentPage]);

    // Update visible pages based on current page and chapter data
    useEffect(() => {
        if (!data) return;

        const start = Math.max(currentPage - PAGE_BUFFER, 0);
        const end = Math.min(currentPage + PAGE_BUFFER, data.chapter.total_pages - 1);

        const newVisiblePages: MangaPage[] = [];
        for (let i = start; i <= end; i++) {
            newVisiblePages.push({
                page: i,
                url: `/api/v1/chapters/${chapterid}/images/${i}?allowExternal=false`,
            });
        }

        setVisiblePages(newVisiblePages);
    }, [currentPage, data, chapterid]);

    let lastEscTime = 0;
    const ESC_THRESHOLD = 400;

    // NAV helpers (page index always increases for "next")
    const goPrev = () => {
        setCurrentPage((prev) => {
            if (prev <= 0) return 0;
            setPrevPage(prev);
            setNavDir(getPhysicalDir(-1));
            return prev - 1;
        });
    };

    const goNext = () => {
        if (!data) return;
        setCurrentPage((prev) => {
            const max = data.chapter.total_pages - 1;
            if (prev >= max) return max;
            setPrevPage(prev);
            setNavDir(getPhysicalDir(+1));
            return prev + 1;
        });
    };

    const goToStart = () => {
        setPrevPage(currentPage);
        setNavDir(getPhysicalDir(-1));
        setCurrentPage(0);
    };

    const goToEnd = () => {
        if (!data) return;
        setPrevPage(currentPage);
        setNavDir(getPhysicalDir(+1));
        setCurrentPage(data.chapter.total_pages - 1);
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            switch (e.key) {
                case 'PageUp':
                    goPrev();
                    break;
                case 'PageDown':
                    goNext();
                    break;
                case 'd':
                case 'ArrowRight':
                    if (readingDirection === 'rtl') goPrev();
                    else goNext();
                    break;
                case 'a':
                case 'ArrowLeft':
                    if (readingDirection === 'rtl') goNext();
                    else goPrev();
                    break;
                case 'Home':
                    goToStart();
                    break;
                case 'End':
                    goToEnd();
                    break;
                case 'm':
                    setShowMenu((prev) => !prev);
                    break;
                case 'Escape':
                    if (Date.now() - lastEscTime < ESC_THRESHOLD) {
                        closeReader();
                    } else {
                        setShowMenu((prev) => !prev);
                        lastEscTime = Date.now();
                    }
                    break;
                case 'f':
                    toggleFullscreen();
                    break;
                case 'l':
                    setReadingDirection('ltr');
                    break;
                case 'r':
                    setReadingDirection('rtl');
                    break;
                default:
                    return;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [readingDirection, data]); // depend on direction so mapping updates

    // Touch/swipe: map based on readingDirection
    useEffect(() => {
        let touchStartX = 0;
        let touchEndX = 0;
        let touchStartY = 0;
        let touchEndY = 0;

        const minSwipeX = 50;
        const minSwipeDown = Math.max(window.innerHeight * 0.25, 220);

        const handleTouchStart = (e: TouchEvent) => {
            const t = e.changedTouches[0];
            touchStartX = t.screenX;
            touchStartY = t.screenY;
        };

        const handleTouchEnd = (e: TouchEvent) => {
            const t = e.changedTouches[0];
            touchEndX = t.screenX;
            touchEndY = t.screenY;
            handleSwipe();
        };

        const handleSwipe = () => {
            const dx = touchEndX - touchStartX; // >0 => swipe right
            const dy = touchEndY - touchStartY; // >0 => swipe down
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);

            if (dy > 0 && absDy >= minSwipeDown && absDy >= absDx * 1.2) {
                closeReader();
                return;
            }

            if (absDx >= minSwipeX && absDx > absDy * 1.1) {
                if (dx > 0) {
                    // right swipe
                    if (readingDirection === 'rtl') goNext();
                    else goPrev();
                } else {
                    // left swipe
                    if (readingDirection === 'rtl') goPrev();
                    else goNext();
                }
            }
        };

        const mainEl = mainRef.current;
        if (mainEl) {
            mainEl.addEventListener('touchstart', handleTouchStart, { passive: true });
            mainEl.addEventListener('touchend', handleTouchEnd, { passive: true });
        }

        return () => {
            if (mainEl) {
                mainEl.removeEventListener('touchstart', handleTouchStart);
                mainEl.removeEventListener('touchend', handleTouchEnd);
            }
        };
    }, [closeReader, mainRef, readingDirection]);

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };

        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        };
    }, []);

    useEffect(() => {
        let timeoutId: number;

        const handleMouseMove = () => {
            setCursorVisible(true);
            clearTimeout(timeoutId);
            timeoutId = window.setTimeout(() => {
                setCursorVisible(false);
            }, 2_000);
        };

        window.addEventListener('mousemove', handleMouseMove);

        return () => {
            clearTimeout(timeoutId);
            window.removeEventListener('mousemove', handleMouseMove);
        };
    }, []);

    useEffect(() => {
        if (!userSettings) return;

        if (userSettings.readerGrayScale) {
            setImageFilter((f) => (f.includes('grayscale(100%)') ? f : f + ' grayscale(100%)'));
        }

        if (userSettings.readerInvert) {
            setImageFilter((f) => (f.includes('invert(100%)') ? f : f + ' invert(100%)'));
        }

        const brightness = userSettings.readerBrightness
            ? Math.round(userSettings.readerBrightness * 100)
            : 100;
        setImageFilter((f) => f.replace(/brightness\(\d+%\)/, '').trim());
        if (brightness !== 100) {
            setImageFilter((f) => f + ` brightness(${brightness}%)`);
        }

        const contrast = userSettings.readerContrast
            ? Math.round(userSettings.readerContrast * 100)
            : 100;
        setImageFilter((f) => f.replace(/contrast\(\d+%\)/, '').trim());
        if (contrast !== 100) {
            setImageFilter((f) => f + ` contrast(${contrast}%)`);
        }

        const previousBackground = document.body.style.backgroundColor;
        if (userSettings.readerBgColor && userSettings.readerBgColor !== 'transparent') {
            document.body.style.backgroundColor = userSettings.readerBgColor;
        } else {
            document.body.style.backgroundColor = previousBackground;
        }

        return () => {
            document.body.style.backgroundColor = previousBackground || '';
        };
    }, [userSettings]);

    if (!chapterid) return <p>Error: Chapter ID is required.</p>;
    if (isLoading)
        return (
            <Page title={t('reader:loading')}>
                <main className="h-full-safe flex items-center justify-center">
                    <LoadingDisplay message={t('reader:loading_chapter')} />
                </main>
            </Page>
        );
    if (error) return <p>Error: {error?.message}</p>;
    if (!data) return <p>Error: Chapter or Manga data not found.</p>;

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

    const NextIcon = readingDirection === 'rtl' ? ArrowBigLeft : ArrowBigRight;
    const PrevIcon = readingDirection === 'rtl' ? ArrowBigRight : ArrowBigLeft;
    const SkipStartIcon = readingDirection === 'rtl' ? ArrowBigRightDash : ArrowBigLeftDash;
    const SkipEndIcon = readingDirection === 'rtl' ? ArrowBigLeftDash : ArrowBigRightDash;

    return (
        <Page
            title={t('reader:title', {
                title: data.manga.title,
                volume: data.chapter.volume_number,
                chapter: data.chapter.chapter_number,
            })}
        >
            <main
                ref={mainRef}
                style={{ touchAction: 'none' }}
                className={`absolute top-0 left-0 w-full h-full-safe flex items-center justify-center overflow-hidden ${
                    cursorVisible ? '' : 'cursor-none'
                }`}
            >
                {/* Edge click zones map to next/prev based on direction */}
                <button
                    className={`fixed left-0 h-full w-1/4 top-0 z-20 ${
                        cursorVisible ? '' : 'cursor-none'
                    }`}
                    onClick={readingDirection === 'rtl' ? goNext : goPrev}
                    aria-label="Left edge"
                />
                <button
                    className={`fixed right-0 h-full w-1/4 top-0 z-20 ${
                        cursorVisible ? '' : 'cursor-none'
                    }`}
                    onClick={readingDirection === 'rtl' ? goPrev : goNext}
                    aria-label="Right edge"
                />
                <button
                    className={`fixed left-0 top-0 h-full w-full z-15 ${
                        cursorVisible ? '' : 'cursor-none'
                    }`}
                    onClick={() => setShowMenu(!showMenu)}
                    aria-label="Toggle menu"
                />

                {/* Menu (top and bottom bars) */}
                {showMenu && (
                    <>
                        <div className="fixed top-0 left-0 w-full p-4 reader-pt-safe z-25 bg-secondary flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <button className="btn-icon-ghost" onClick={closeReader}>
                                    <ArrowLeft className="h-5 w-5" />
                                </button>
                                <h1>
                                    {t('reader:title', {
                                        title: data.manga.title,
                                        volume: data.chapter.volume_number,
                                        chapter: data.chapter.chapter_number,
                                    })}
                                </h1>
                            </div>
                            <div className="flex items-center gap-3">
                                <button
                                    className="btn-ghost px-3 py-1 rounded-xl"
                                    onClick={() =>
                                        setReadingDirection((d) => (d === 'rtl' ? 'ltr' : 'rtl'))
                                    }
                                    title={
                                        readingDirection === 'rtl'
                                            ? t('reader:switch_to_ltr')
                                            : t('reader:switch_to_rtl')
                                    }
                                    aria-label={
                                        readingDirection === 'rtl'
                                            ? t('reader:switch_to_ltr')
                                            : t('reader:switch_to_rtl')
                                    }
                                >
                                    {readingDirection === 'rtl'
                                        ? t('reader:rtl_long')
                                        : t('reader:ltr_long')}
                                </button>

                                <button
                                    className="hidden md:inline btn-ghost"
                                    title={t('reader:keyboard_shortcuts')}
                                    onClick={openKeyboardShortcuts}
                                >
                                    <Keyboard />
                                </button>

                                <button
                                    className="hidden md:inline btn-ghost"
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
                        <div className="fixed bottom-0 left-0 w-full px-4 py-2 reader-pb-safe z-25 bg-secondary flex items-center justify-center gap-5 md:gap-15">
                            {readingDirection === 'rtl' ? (
                                // RTL order: End | Next | Page | Prev | Start
                                <>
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
                                            total: data.chapter.total_pages,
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
                                </>
                            ) : (
                                // LTR order: Start | Prev | Page | Next | End
                                <>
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
                                            total: data.chapter.total_pages,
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
                                </>
                            )}
                        </div>
                    </>
                )}

                {/* Pages */}
                {visiblePages.map((page) => {
                    const isActive = page.page === currentPage;
                    const isPrev = page.page === prevPage;

                    let motionClass = '';
                    if (navDir) {
                        if (isActive) {
                            motionClass =
                                navDir === 'left' ? 'enter-from-right' : 'enter-from-left';
                        } else if (isPrev) {
                            motionClass = navDir === 'left' ? 'exit-to-left' : 'exit-to-right';
                        }
                    }

                    return (
                        <img
                            key={page.page}
                            src={page.url}
                            alt={t('reader:page_alt', { pagenum: page.page + 1 })}
                            loading="lazy"
                            className={[
                                'reader-page',
                                isActive ? '' : 'reader-page--hidden',
                                motionClass,
                            ].join(' ')}
                            style={{ filter: imageFilter }}
                        />
                    );
                })}

                {/* Next chapter button */}
                {currentPage === data.chapter.total_pages - 1 && data.nextChapterId && (
                    <div className="bg-background fixed bottom-26 md:bottom-48 left-1/2 -translate-x-1/2 z-20 rounded-lg">
                        <Link
                            className="btn px-6 py-3 shadow-lg"
                            to={`/reader/${data.nextChapterId}?startPage=0&from=${comingFrom || 'manga'}`}
                        >
                            <CircleArrowRight />
                            {t('reader:next_chapter')}
                        </Link>
                    </div>
                )}
            </main>

            <KeyboardShortcutsModal
                isOpen={showKeyboardShortcuts}
                onClose={closeKeyboardShortcuts}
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
                    { key: 'L', description: t('reader:rtl_long') },
                    { key: 'R', description: t('reader:ltr_long') },
                ]}
            />
        </Page>
    );
};

export default Reader;
