import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeft,
    ChevronFirst,
    ChevronLast,
    ChevronLeft,
    ChevronRight,
    Keyboard,
    Maximize,
    Minimize,
    SkipForward,
} from 'lucide-react';
import type { ReaderData } from '@inkami/shared/interfaces/ReaderData';
import type { ReadingDirection } from '@inkami/shared/interfaces/MangaAttributes';
import type { UserSettings } from '@inkami/shared/interfaces/UserSettingsAttributes';
import { ensureFreshToken } from '@/auth/refresh';
import { useApiQuery } from '@/hooks/rq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { PagedReader } from './PagedReader';
import { VerticalReader } from './VerticalReader';
import { useReadingProgress } from './useReadingProgress';

function useStoredDirection(
    mangaId: string | undefined,
    fallback: ReadingDirection | null | undefined
) {
    const key = `readingDirection.${mangaId}`;
    const [direction, setDirection] = useState<ReadingDirection | null>(null);
    const stored = mangaId ? (localStorage.getItem(key) as ReadingDirection | null) : null;
    const value = direction ?? stored ?? fallback ?? 'rtl';
    const set = (next: ReadingDirection) => {
        setDirection(next);
        if (mangaId) localStorage.setItem(key, next);
    };
    return [value, set] as const;
}

function Reader({ data, initialPage }: { data: ReaderData; initialPage: number }) {
    const { t } = useTranslation(['reader']);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const rootRef = useRef<HTMLDivElement>(null);
    const lastEscRef = useRef(0);

    const { chapter, manga } = data;
    const total = chapter.total_pages;
    const [page, setPage] = useState(Math.min(initialPage, Math.max(total - 1, 0)));
    const [controls, setControls] = useState(true);
    const [shortcutsOpen, setShortcutsOpen] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);
    const [jumpTo, setJumpTo] = useState<{ page: number } | null>(null);
    const [direction, setDirection] = useStoredDirection(manga.id, manga.reading_direction);

    const title = t('reader:title', {
        title: manga.display_title || manga.title,
        volume: chapter.volume_number ?? '–',
        chapter: chapter.chapter_number,
    });
    useDocumentTitle(title);
    useReadingProgress(chapter.id, manga.id, page, total);

    const { data: settings } = useApiQuery<UserSettings>(['usersettings'], '/api/v1/usersettings');
    const imageFilter = settings
        ? [
              settings.readerGrayScale && 'grayscale(1)',
              settings.readerInvert && 'invert(1)',
              settings.readerContrast != null && `contrast(${settings.readerContrast})`,
              settings.readerBrightness != null && `brightness(${settings.readerBrightness})`,
          ]
              .filter(Boolean)
              .join(' ') || undefined
        : undefined;
    const bgColor =
        settings?.readerBgColor && settings.readerBgColor !== 'transparent'
            ? settings.readerBgColor
            : undefined;

    // Keep the session alive while reading for a long time.
    useEffect(() => {
        const interval = setInterval(() => void ensureFreshToken(), 2 * 60 * 1000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const onChange = () => setFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    const close = useCallback(() => {
        navigate(searchParams.get('from') === 'manga' ? `/manga/${manga.id}` : '/');
    }, [navigate, searchParams, manga.id]);

    const goTo = useCallback(
        (target: number) => {
            const next = Math.min(Math.max(target, 0), total - 1);
            setPage(next);
            if (direction === 'vertical') setJumpTo({ page: next });
        },
        [total, direction]
    );
    const prev = useCallback(() => goTo(page - 1), [goTo, page]);
    const next = useCallback(() => goTo(page + 1), [goTo, page]);
    const toggleControls = useCallback(() => setControls((c) => !c), []);
    const toggleFullscreen = useCallback(() => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void rootRef.current?.requestFullscreen();
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (shortcutsOpen || e.metaKey || e.ctrlKey || e.altKey) return;
            const paged = direction !== 'vertical';
            const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            let handled = true;
            if (paged && (key === 'ArrowLeft' || key === 'a')) {
                if (direction === 'rtl') next();
                else prev();
            } else if (paged && (key === 'ArrowRight' || key === 'd')) {
                if (direction === 'rtl') prev();
                else next();
            } else if (paged && key === 'PageDown') next();
            else if (paged && key === 'PageUp') prev();
            else if (key === 'Home') goTo(0);
            else if (key === 'End') goTo(total - 1);
            else if (key === 'm') toggleControls();
            else if (key === 'f') toggleFullscreen();
            else if (key === 'Escape') {
                // A double press leaves the reader, a single one toggles the controls.
                if (Date.now() - lastEscRef.current < 400) close();
                else toggleControls();
                lastEscRef.current = Date.now();
            } else handled = false;
            if (handled) e.preventDefault();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [
        direction,
        next,
        prev,
        goTo,
        total,
        toggleControls,
        toggleFullscreen,
        close,
        shortcutsOpen,
    ]);

    const directionItems: { value: ReadingDirection; label: string }[] = [
        { value: 'rtl', label: t('reader:rtl_long') },
        { value: 'ltr', label: t('reader:ltr_long') },
        { value: 'vertical', label: t('reader:vertical_long') },
    ];

    const isLastPage = page === total - 1;
    const rtl = direction === 'rtl';
    // Controls follow the reading direction: in RTL, "forward" is on the left.
    const navButtons = [
        {
            icon: <ChevronFirst />,
            label: t('reader:go_to_start'),
            onClick: () => goTo(0),
            disabled: page === 0,
        },
        {
            icon: <ChevronLeft />,
            label: t('reader:go_to_previous'),
            onClick: prev,
            disabled: page === 0,
        },
        {
            icon: <ChevronRight />,
            label: t('reader:go_to_next'),
            onClick: next,
            disabled: isLastPage,
        },
        {
            icon: <ChevronLast />,
            label: t('reader:go_to_end'),
            onClick: () => goTo(total - 1),
            disabled: isLastPage,
        },
    ];
    const ordered = rtl ? [...navButtons].reverse() : navButtons;
    const mirror = rtl ? '[&_svg]:-scale-x-100' : '';

    const pill =
        'pointer-events-auto rounded-full border bg-background/72 shadow-lg shadow-black/5 backdrop-blur-xl supports-[backdrop-filter]:bg-background/56 dark:shadow-black/30';
    const bar =
        'pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-2 px-3 transition-[translate,opacity] duration-200 motion-reduce:transition-none';
    const chapterLabel =
        chapter.volume_number != null
            ? t('reader:chapter_label', {
                  volume: chapter.volume_number,
                  chapter: chapter.chapter_number,
              })
            : t('reader:chapter_label_no_volume', { chapter: chapter.chapter_number });
    const navButton = (b: (typeof navButtons)[number]) => (
        <Button
            key={b.label}
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={b.onClick}
            disabled={b.disabled}
            aria-label={b.label}
        >
            {b.icon}
        </Button>
    );

    return (
        <div
            ref={rootRef}
            className="fixed inset-0 bg-background text-foreground"
            style={bgColor ? { backgroundColor: bgColor } : undefined}
        >
            {direction === 'vertical' ? (
                <VerticalReader
                    chapterId={chapter.id}
                    totalPages={total}
                    initialPage={page}
                    jumpTo={jumpTo}
                    onPageChange={setPage}
                    onToggleControls={toggleControls}
                    imageFilter={imageFilter}
                />
            ) : (
                <PagedReader
                    chapterId={chapter.id}
                    totalPages={total}
                    page={page}
                    direction={direction}
                    onPrev={prev}
                    onNext={next}
                    onToggleControls={toggleControls}
                    onSwipeDown={close}
                    imageFilter={imageFilter}
                />
            )}

            <header
                className={cn(
                    bar,
                    'top-0 pt-[calc(env(safe-area-inset-top)+0.75rem)]',
                    !controls && '-translate-y-[150%] opacity-0'
                )}
            >
                <div
                    className={cn(
                        pill,
                        'flex h-14 w-full max-w-3xl items-center gap-1 ps-1.5 pe-2'
                    )}
                >
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full"
                        onClick={close}
                        aria-label={t('reader:back')}
                    >
                        <ArrowLeft />
                    </Button>
                    <div className="flex min-w-0 flex-1 flex-col px-1 leading-tight" title={title}>
                        <h1 className="truncate font-semibold text-sm">
                            {manga.display_title || manga.title}
                        </h1>
                        <p className="truncate text-muted-foreground text-xs">
                            {chapter.title ? `${chapterLabel} · ${chapter.title}` : chapterLabel}
                        </p>
                    </div>
                    <Select
                        items={directionItems}
                        value={direction}
                        onValueChange={(v) => setDirection(v as ReadingDirection)}
                    >
                        <SelectTrigger
                            size="sm"
                            className="w-auto min-w-28 rounded-full before:rounded-full"
                            aria-label={t('reader:reading_direction')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectPopup>
                            {directionItems.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectPopup>
                    </Select>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full max-md:hidden"
                        onClick={() => setShortcutsOpen(true)}
                        aria-label={t('reader:keyboard_shortcuts')}
                    >
                        <Keyboard />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full max-md:hidden"
                        onClick={toggleFullscreen}
                        aria-label={t('reader:fullscreen')}
                    >
                        {fullscreen ? <Minimize /> : <Maximize />}
                    </Button>
                </div>
            </header>

            <footer
                className={cn(
                    bar,
                    'bottom-0 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]',
                    !controls && 'translate-y-[150%] opacity-0'
                )}
            >
                {isLastPage && data.nextChapterId && (
                    <Button
                        size="lg"
                        className="pointer-events-auto rounded-full ps-4 pe-5 shadow-lg"
                        render={
                            <Link
                                to={`/reader/${data.nextChapterId}?${searchParams.get('from') === 'manga' ? 'from=manga' : ''}`}
                                replace
                            />
                        }
                    >
                        <SkipForward />
                        {t('reader:next_chapter')}
                    </Button>
                )}
                <div className={cn(pill, 'flex h-14 w-full max-w-2xl items-center gap-1 px-1.5')}>
                    <div className={cn('flex items-center', mirror)}>
                        {ordered.slice(0, 2).map(navButton)}
                    </div>
                    <Slider
                        min={0}
                        max={Math.max(total - 1, 0)}
                        value={page}
                        onValueChange={(v) => goTo(Array.isArray(v) ? v[0] : v)}
                        className={cn('mx-2 flex-1', rtl && '-scale-x-100')}
                        aria-label={t('reader:page', { current: page + 1, total })}
                    />
                    <span
                        className="shrink-0 rounded-full bg-foreground/8 px-2.5 py-1 font-medium text-xs tabular-nums"
                        aria-hidden
                    >
                        {page + 1} / {total}
                    </span>
                    <div className={cn('flex items-center', mirror)}>
                        {ordered.slice(2).map(navButton)}
                    </div>
                </div>
            </footer>

            <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
                <DialogPopup className="sm:max-w-md" portalProps={{ container: rootRef }}>
                    <DialogHeader>
                        <DialogTitle>{t('reader:keyboard_shortcuts')}</DialogTitle>
                    </DialogHeader>
                    <DialogPanel>
                        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 text-sm">
                            {[
                                [
                                    ['←', 'A'],
                                    rtl ? t('reader:next_page') : t('reader:previous_page'),
                                ],
                                [
                                    ['→', 'D'],
                                    rtl ? t('reader:previous_page') : t('reader:next_page'),
                                ],
                                [['PgUp'], t('reader:go_to_previous')],
                                [['PgDn'], t('reader:go_to_next')],
                                [['Home'], t('reader:go_to_start')],
                                [['End'], t('reader:go_to_end')],
                                [['M'], t('reader:toggle_menu')],
                                [['Esc'], t('reader:toggle_menu_esc')],
                                [['F'], t('reader:fullscreen')],
                            ].map(([keys, label]) => (
                                <div key={String(label)} className="contents">
                                    <dt className="flex gap-1">
                                        {(keys as string[]).map((k) => (
                                            <Kbd key={k}>{k}</Kbd>
                                        ))}
                                    </dt>
                                    <dd>{label as string}</dd>
                                </div>
                            ))}
                        </dl>
                    </DialogPanel>
                </DialogPopup>
            </Dialog>
        </div>
    );
}

export default function ReaderPage() {
    const { t } = useTranslation(['reader']);
    const { chapterid = '' } = useParams<{ chapterid: string }>();
    const [searchParams] = useSearchParams();
    const startPage = Number(searchParams.get('startPage'));
    // startPage is the one-based page the user reached, so it is reopened there.
    const initialPage = Number.isFinite(startPage) && startPage > 0 ? startPage - 1 : 0;

    const { data, isLoading, error } = useApiQuery<ReaderData>(
        ['readerdata', chapterid],
        `/api/v1/chapters/${chapterid}/readerdata`
    );

    if (isLoading)
        return <LoadingState className="min-h-dvh" label={t('reader:loading_chapter')} />;
    if (error || !data) return <ErrorState error={error ?? 'Chapter not found'} />;

    // Keyed so moving to the next chapter starts fresh state and progress tracking.
    return <Reader key={data.chapter.id} data={data} initialPage={initialPage} />;
}
