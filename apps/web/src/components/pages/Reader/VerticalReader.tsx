import { useEffect, useRef } from 'react';
import { pageUrl } from './PagedReader';

/**
 * All pages stacked for scrolling (webtoon style). The current page is the
 * last one whose top has scrolled past the top edge.
 */
export function VerticalReader({
    chapterId,
    totalPages,
    initialPage,
    jumpTo,
    onPageChange,
    onToggleControls,
    imageFilter,
}: {
    chapterId: string;
    totalPages: number;
    initialPage: number;
    /** Changes when the page should be scrolled into view, e.g. from the controls. */
    jumpTo: { page: number } | null;
    onPageChange: (page: number) => void;
    onToggleControls: () => void;
    imageFilter?: string;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const imgsRef = useRef<(HTMLImageElement | null)[]>([]);

    useEffect(() => {
        imgsRef.current[initialPage]?.scrollIntoView({ block: 'start' });
        // Only on mount; later jumps go through `jumpTo`.
    }, []);

    useEffect(() => {
        if (jumpTo)
            imgsRef.current[jumpTo.page]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, [jumpTo]);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        let frame = 0;
        const onScroll = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const top = el.scrollTop + 24;
                let current = 0;
                imgsRef.current.forEach((img, i) => {
                    if (img && img.offsetTop <= top) current = i;
                });
                onPageChange(current);
            });
        };
        el.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            el.removeEventListener('scroll', onScroll);
            cancelAnimationFrame(frame);
        };
    }, [onPageChange]);

    return (
        <div ref={containerRef} className="size-full overflow-y-auto overscroll-contain">
            <div className="mx-auto flex max-w-3xl flex-col items-center">
                {Array.from({ length: totalPages }, (_, p) => (
                    <img
                        key={p}
                        ref={(el) => {
                            imgsRef.current[p] = el;
                        }}
                        src={pageUrl(chapterId, p)}
                        alt={`Page ${p + 1}`}
                        loading="lazy"
                        className="min-h-40 w-full select-none bg-muted/30"
                        style={{ filter: imageFilter }}
                        onClick={onToggleControls}
                    />
                ))}
            </div>
        </div>
    );
}
