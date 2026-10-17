import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

const SAVE_INTERVAL = 5_000;

/**
 * Saves the reading position: every few seconds while reading, right away on the
 * last page, and when leaving the reader (in-app navigation or closing the tab).
 * `page` is zero-based; the server stores the one-based page that was reached.
 */
export function useReadingProgress(
    chapterId: string,
    mangaId: string,
    page: number,
    totalPages: number
) {
    const queryClient = useQueryClient();
    const savedRef = useRef<number | null>(null);
    const pageRef = useRef(page);
    pageRef.current = page;

    useEffect(() => {
        const save = (useBeacon = false) => {
            const current = pageRef.current;
            if (savedRef.current === current) return;
            savedRef.current = current;
            const body = { chapterId, currentPage: current + 1 };
            if (useBeacon) {
                // The tab is closing; a beacon survives that, and the cookie authenticates it.
                navigator.sendBeacon(
                    '/api/v1/reading/chapterProgress',
                    new Blob([JSON.stringify(body)], { type: 'application/json' })
                );
                return;
            }
            api.put('/api/v1/reading/chapterProgress', body).catch(() => {
                savedRef.current = null;
            });
        };

        const interval = setInterval(() => save(), SAVE_INTERVAL);
        const onUnload = () => save(true);
        window.addEventListener('pagehide', onUnload);

        return () => {
            clearInterval(interval);
            window.removeEventListener('pagehide', onUnload);
            save();
            void queryClient.invalidateQueries({ queryKey: ['continueReading'] });
            void queryClient.invalidateQueries({ queryKey: ['mangaChapters', mangaId] });
            void queryClient.invalidateQueries({ queryKey: ['nextChapterToRead', mangaId] });
        };
    }, [chapterId, mangaId, queryClient]);

    // Finishing a chapter is worth saving immediately.
    useEffect(() => {
        if (totalPages > 0 && page === totalPages - 1 && savedRef.current !== page) {
            savedRef.current = page;
            api.put('/api/v1/reading/chapterProgress', {
                chapterId,
                currentPage: totalPages,
            }).catch(() => {
                savedRef.current = null;
            });
        }
    }, [page, totalPages, chapterId]);
}
