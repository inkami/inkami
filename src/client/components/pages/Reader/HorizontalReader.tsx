import React, { useEffect, useRef, useState } from 'react';
import { ReaderData } from '../../../../common/interfaces/ReaderData';
import { ReadingDirection } from '../../../../common/interfaces/MangaAttributes';
import './horizontalReader.css';
import { LoaderCircle } from 'lucide-react';

interface Props {
    chapterId: string;
    readerData: ReaderData;
    currentPage: number;
    setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
    initialPage: number;
    readingDirection: ReadingDirection;
    toggleMenu: () => void;
    closeReader?: () => void;
    toggleFullscreen?: () => void;
}

const HorizontalReader: React.FC<Props> = ({
    chapterId,
    readerData,
    currentPage,
    setCurrentPage,
    initialPage,
    readingDirection,
    toggleMenu,
    closeReader,
    toggleFullscreen,
}) => {
    const imgsRef = useRef<Array<HTMLImageElement | null>>([]);
    const [navDir, setNavDir] = useState<'left' | 'right' | null>(null);
    const [prevPage, setPrevPage] = useState<number>(initialPage);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const lastEscTimeRef = useRef<number | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const PAGE_BUFFER = 3;

    const prevCurrentRef = useRef<number>(initialPage);

    const getPhysicalDir = (delta: 1 | -1): 'left' | 'right' => {
        if (readingDirection === 'rtl') return delta > 0 ? 'right' : 'left';
        return delta > 0 ? 'left' : 'right';
    };

    useEffect(() => {
        setIsLoading(true);
        const img = imgsRef.current[currentPage];
        if (img && img.complete) {
            setIsLoading(false);
        } else if (img) {
            const handleLoad = () => {
                setIsLoading(false);
            };
            img.addEventListener('load', handleLoad);
            return () => {
                img.removeEventListener('load', handleLoad);
            };
        }
    }, [currentPage]);

    useEffect(() => {
        setCurrentPage(initialPage);
    }, [initialPage, setCurrentPage]);

    // if parent makes direct changes to currentPage, set navDir and prevPage for animations
    useEffect(() => {
        const prev = prevCurrentRef.current;
        if (currentPage !== prev) {
            setPrevPage(prev);
            setNavDir(getPhysicalDir(currentPage > prev ? +1 : -1));
            prevCurrentRef.current = currentPage;
        }
    }, [currentPage, readingDirection]);

    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'PageDown') next();
            if (e.key === 'PageUp') prev();
            if (e.key === 'ArrowRight' || e.key === 'd') {
                if (readingDirection === 'rtl') prev();
                else next();
            }
            if (e.key === 'ArrowLeft' || e.key === 'a') {
                if (readingDirection === 'rtl') next();
                else prev();
            }
            if (e.key === 'Home') {
                setPrevPage(currentPage);
                setNavDir(getPhysicalDir(-1));
                setCurrentPage(0);
            }
            if (e.key === 'End') {
                setPrevPage(currentPage);
                setNavDir(getPhysicalDir(+1));
                setCurrentPage(readerData.chapter.total_pages - 1);
            }
            if (e.key === 'm') {
                toggleMenu();
            }
            if (e.key === 'f') {
                toggleFullscreen?.();
            }
            if (e.key === 'Escape') {
                const ESC_THRESHOLD = 400;
                if (
                    lastEscTimeRef.current !== null &&
                    Date.now() - lastEscTimeRef.current < ESC_THRESHOLD
                ) {
                    closeReader?.();
                } else {
                    toggleMenu();
                }
                lastEscTimeRef.current = Date.now();
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [readingDirection, readerData, currentPage, toggleMenu, closeReader, toggleFullscreen]);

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
                closeReader?.();
                return;
            }

            if (absDx >= minSwipeX && absDx > absDy * 1.1) {
                if (dx > 0) {
                    // right swipe
                    if (readingDirection === 'rtl') next();
                    else prev();
                } else {
                    // left swipe
                    if (readingDirection === 'rtl') prev();
                    else next();
                }
            }
        };

        const el = containerRef.current;
        if (el) {
            el.addEventListener('touchstart', handleTouchStart, { passive: true });
            el.addEventListener('touchend', handleTouchEnd, { passive: true });
        }

        return () => {
            if (el) {
                el.removeEventListener('touchstart', handleTouchStart);
                el.removeEventListener('touchend', handleTouchEnd);
            }
        };
    }, [readingDirection, closeReader]);

    const prev = () => {
        setPrevPage(currentPage);
        setNavDir(getPhysicalDir(-1));
        setCurrentPage((p: number) => Math.max(0, p - 1));
    };

    const next = () => {
        setPrevPage(currentPage);
        setNavDir(getPhysicalDir(+1));
        setCurrentPage((p: number) => Math.min(readerData.chapter.total_pages - 1, p + 1));
    };

    const start = Math.max(currentPage - PAGE_BUFFER, 0);
    const end = Math.min(currentPage + PAGE_BUFFER, readerData.chapter.total_pages - 1);
    const visiblePages = [] as { page: number; url: string }[];
    for (let i = start; i <= end; i++) {
        visiblePages.push({
            page: i,
            url: `/api/v1/chapters/${chapterId}/images/${i}?allowExternal=false`,
        });
    }

    return (
        <div ref={containerRef} className="w-full h-screen flex items-center justify-center">
            <button
                className="absolute left-0 top-0 h-full w-1/4 z-50"
                onClick={readingDirection === 'rtl' ? next : prev}
                aria-label="Left edge"
            />
            <button
                className="absolute right-0 top-0 h-full w-1/4 z-50"
                onClick={readingDirection === 'rtl' ? prev : next}
                aria-label="Right edge"
            />

            {isLoading && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                    <LoaderCircle className="animate-spin text-muted-foreground h-15 w-15" />
                </div>
            )}

            {visiblePages.map((p) => {
                const isActive = p.page === currentPage;
                const isPrev = p.page === prevPage;

                let motionClass = '';
                if (navDir) {
                    if (isActive) {
                        motionClass = navDir === 'left' ? 'enter-from-right' : 'enter-from-left';
                    } else if (isPrev) {
                        motionClass = navDir === 'left' ? 'exit-to-left' : 'exit-to-right';
                    }
                }

                let positionClass = 'reader-page--center';
                if (p.page < currentPage) positionClass = 'reader-page--left';
                else if (p.page > currentPage) positionClass = 'reader-page--right';

                return (
                    <img
                        ref={(el) => {
                            imgsRef.current[p.page] = el;
                        }}
                        key={p.page}
                        src={p.url}
                        alt={`Page ${p.page + 1}`}
                        loading="lazy"
                        className={[
                            'z-30 reader-page',
                            isActive ? '' : 'reader-page--hidden',
                            motionClass,
                            positionClass,
                        ].join(' ')}
                        onClick={toggleMenu}
                    />
                );
            })}
        </div>
    );
};

export default HorizontalReader;
