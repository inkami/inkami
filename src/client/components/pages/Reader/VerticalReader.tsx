import React, { useEffect, useRef } from 'react';
import { ReaderData } from '../../../../common/interfaces/ReaderData';

interface Props {
    chapterId: string;
    readerData: ReaderData;
    currentPage: number;
    setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
    initialPage: number;
    toggleMenu: () => void;
}

const VerticalReader: React.FC<Props> = ({
    chapterId,
    readerData,
    currentPage,
    setCurrentPage,
    initialPage,
    toggleMenu,
}) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const imgsRef = useRef<Array<HTMLImageElement | null>>([]);

    useEffect(() => {
        // scroll to initial page on mount
        const container = containerRef.current;
        if (!container) return;

        const target = imgsRef.current[initialPage];
        if (target) {
            // scroll so target is near top with small offset
            container.scrollTo({ top: target.offsetTop - 12, behavior: 'auto' });
            setCurrentPage(initialPage);
        }
    }, [initialPage, setCurrentPage]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let raf = 0;
        const onScroll = () => {
            if (raf) cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                const top = container.scrollTop + 24;
                let best = 0;
                for (let i = 0; i < imgsRef.current.length; i++) {
                    const el = imgsRef.current[i];
                    if (!el) continue;
                    if (el.offsetTop <= top) best = i;
                }
                setCurrentPage(best);
            });
        };

        container.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            container.removeEventListener('scroll', onScroll);
            if (raf) cancelAnimationFrame(raf);
        };
    }, [setCurrentPage]);

    const pages = new Array(readerData.chapter.total_pages).fill(0).map((_, i) => i);

    return (
        <div
            ref={containerRef}
            className="w-full h-full-safe overflow-y-auto reader-vertical flex flex-col items-center"
            style={{ WebkitOverflowScrolling: 'touch' }}
        >
            {pages.map((p) => (
                <img
                    ref={(el) => {
                        imgsRef.current[p] = el;
                    }}
                    key={p}
                    src={`/api/v1/chapters/${chapterId}/images/${p}?allowExternal=false`}
                    alt={`Page ${p + 1}`}
                    className={`max-w-full reader-page-vertical ${p === currentPage ? 'is-active' : ''}`}
                    loading="lazy"
                    onClick={toggleMenu}
                />
            ))}
        </div>
    );
};

export default VerticalReader;
