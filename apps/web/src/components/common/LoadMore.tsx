import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export function LoadMore({
    hasNextPage,
    isFetching,
    paused,
    onLoadMore,
}: {
    hasNextPage: boolean;
    isFetching: boolean;
    paused: boolean;
    onLoadMore: () => void;
}) {
    const { t } = useTranslation(['main']);
    const ref = useRef<HTMLDivElement>(null);
    const onLoadMoreRef = useRef(onLoadMore);
    onLoadMoreRef.current = onLoadMore;

    useEffect(() => {
        const el = ref.current;
        if (!el || !hasNextPage || isFetching || paused) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) onLoadMoreRef.current();
            },
            { rootMargin: '600px 0px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [hasNextPage, isFetching, paused]);

    if (!hasNextPage) return null;

    return (
        <div ref={ref} className="flex justify-center pt-8">
            {isFetching ? (
                <Spinner className="size-6 text-muted-foreground" />
            ) : (
                <Button variant="outline" size="sm" onClick={onLoadMore}>
                    {t('main:load_more')}
                </Button>
            )}
        </div>
    );
}
