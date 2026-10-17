import { useEffect, useRef, useState } from 'react';
import type { ReadingDirection } from '@inkami/shared/interfaces/MangaAttributes';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import './reader.css';

/** Pages before and after the current one that stay mounted, so they are preloaded. */
const PAGE_BUFFER = 3;

export function pageUrl(chapterId: string, page: number) {
    return `/api/v1/chapters/${chapterId}/images/${page}?allowExternal=false`;
}

/**
 * One page at a time. Tapping the outer quarters turns pages (mirrored for RTL),
 * tapping the middle toggles the reader controls, and horizontal swipes turn pages.
 */
export function PagedReader({
    chapterId,
    totalPages,
    page,
    direction,
    onPrev,
    onNext,
    onToggleControls,
    onSwipeDown,
}: {
    chapterId: string;
    totalPages: number;
    page: number;
    direction: Exclude<ReadingDirection, 'vertical'>;
    onPrev: () => void;
    onNext: () => void;
    onToggleControls: () => void;
    onSwipeDown: () => void;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [loaded, setLoaded] = useState<Record<number, boolean>>({});
    const [motion, setMotion] = useState<{ from: number; dir: 'left' | 'right' } | null>(null);
    const [lastPage, setLastPage] = useState(page);

    // Animate in the direction the reader moves through the book.
    if (page !== lastPage) {
        const forward = page > lastPage;
        const towardsLeft = direction === 'rtl' ? !forward : forward;
        setMotion({ from: lastPage, dir: towardsLeft ? 'left' : 'right' });
        setLastPage(page);
    }

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        let startX = 0;
        let startY = 0;
        const onStart = (e: TouchEvent) => {
            startX = e.changedTouches[0].screenX;
            startY = e.changedTouches[0].screenY;
        };
        const onEnd = (e: TouchEvent) => {
            const dx = e.changedTouches[0].screenX - startX;
            const dy = e.changedTouches[0].screenY - startY;
            if (
                dy > Math.max(window.innerHeight * 0.25, 220) &&
                Math.abs(dy) >= Math.abs(dx) * 1.2
            ) {
                onSwipeDown();
            } else if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.1) {
                const swipedRight = dx > 0;
                if (swipedRight === (direction === 'rtl')) onNext();
                else onPrev();
            }
        };
        el.addEventListener('touchstart', onStart, { passive: true });
        el.addEventListener('touchend', onEnd, { passive: true });
        return () => {
            el.removeEventListener('touchstart', onStart);
            el.removeEventListener('touchend', onEnd);
        };
    }, [direction, onNext, onPrev, onSwipeDown]);

    const pages: number[] = [];
    for (
        let i = Math.max(0, page - PAGE_BUFFER);
        i <= Math.min(totalPages - 1, page + PAGE_BUFFER);
        i++
    ) {
        pages.push(i);
    }

    const left = direction === 'rtl' ? onNext : onPrev;
    const right = direction === 'rtl' ? onPrev : onNext;

    return (
        <div
            ref={containerRef}
            className="relative flex size-full items-center justify-center overflow-hidden"
        >
            <button
                type="button"
                className="absolute inset-y-0 start-0 z-20 w-1/4 cursor-w-resize outline-none"
                onClick={left}
                aria-label={direction === 'rtl' ? 'Next page' : 'Previous page'}
                tabIndex={-1}
            />
            <button
                type="button"
                className="absolute inset-y-0 end-0 z-20 w-1/4 cursor-e-resize outline-none"
                onClick={right}
                aria-label={direction === 'rtl' ? 'Previous page' : 'Next page'}
                tabIndex={-1}
            />

            {!loaded[page] && (
                <Spinner className="absolute top-1/2 left-1/2 z-10 size-8 -translate-1/2 text-muted-foreground" />
            )}

            {pages.map((p) => {
                const active = p === page;
                const exiting = motion && p === motion.from;
                return (
                    <img
                        key={p}
                        src={pageUrl(chapterId, p)}
                        alt={`Page ${p + 1}`}
                        draggable={false}
                        onLoad={() => setLoaded((l) => ({ ...l, [p]: true }))}
                        onClick={onToggleControls}
                        className={cn(
                            'reader-page select-none',
                            !active && 'reader-page--hidden',
                            motion &&
                                active &&
                                (motion.dir === 'left' ? 'enter-from-right' : 'enter-from-left'),
                            exiting && (motion.dir === 'left' ? 'exit-to-left' : 'exit-to-right')
                        )}
                    />
                );
            })}
        </div>
    );
}
