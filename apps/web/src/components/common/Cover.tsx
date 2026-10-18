import { useState, type ReactNode } from 'react';
import { EyeOff, ImageOff } from 'lucide-react';
import { cn } from '@/lib/utils';

// Same book look as the iOS app's covers (ios/Inkami/Features/Home/Cards.swift):
// a spine fold on the left edge and light falling from the top.
const SPINE =
    'linear-gradient(to right, rgb(0 0 0 / 0.28) 0%, rgb(255 255 255 / 0.12) 3.5%, rgb(0 0 0 / 0.08) 6%, transparent 12%)';
const LIGHT = 'linear-gradient(to bottom, rgb(255 255 255 / 0.14), transparent, rgb(0 0 0 / 0.12))';

/**
 * A 2:3 cover drawn like a book, with a skeleton while loading and an icon
 * when the image is missing. `blurred` hides the image behind a heavy blur.
 */
export function Cover({
    src,
    alt,
    blurred = false,
    className,
    children,
}: {
    src: string;
    alt: string;
    blurred?: boolean;
    className?: string;
    /** Overlays such as progress bars, rendered above the image. */
    children?: ReactNode;
}) {
    const [state, setState] = useState<'loading' | 'loaded' | 'error'>('loading');
    const [lastSrc, setLastSrc] = useState(src);

    // Reset when the image changes, e.g. after a cover update.
    if (src !== lastSrc) {
        setLastSrc(src);
        setState('loading');
    }

    return (
        <div
            className={cn(
                'relative aspect-2/3 w-full overflow-hidden rounded-[0.5rem] bg-muted',
                'shadow-[0_1px_3px_rgb(0_0_0/0.14),0_6px_16px_rgb(0_0_0/0.2)]',
                // Lifts like a book being picked up when the surrounding card is hovered or focused.
                'transition-[translate,box-shadow] duration-200 ease-out',
                'group-hover:-translate-y-1 group-hover:shadow-[0_2px_4px_rgb(0_0_0/0.12),0_12px_24px_rgb(0_0_0/0.24)]',
                'group-focus-visible:-translate-y-1 group-focus-visible:shadow-[0_2px_4px_rgb(0_0_0/0.12),0_12px_24px_rgb(0_0_0/0.24)]',
                'group-has-focus-visible:-translate-y-1 group-has-focus-visible:shadow-[0_2px_4px_rgb(0_0_0/0.12),0_12px_24px_rgb(0_0_0/0.24)]',
                'motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-focus-visible:translate-y-0 motion-reduce:group-has-focus-visible:translate-y-0',
                // Faint edge, drawn above the image and its overlays.
                'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-foreground/8 after:ring-inset',
                state === 'loading' && 'animate-pulse',
                className
            )}
        >
            {state === 'error' ? (
                <div className="flex size-full items-center justify-center text-muted-foreground">
                    <ImageOff className="size-8 opacity-60" aria-hidden />
                </div>
            ) : (
                <img
                    src={src}
                    alt={alt}
                    loading="lazy"
                    className={cn(
                        'size-full object-cover transition-opacity duration-300',
                        state === 'loaded' ? 'opacity-100' : 'opacity-0',
                        blurred && 'scale-110 blur-xl'
                    )}
                    onLoad={() => setState('loaded')}
                    onError={() => setState('error')}
                />
            )}
            {state !== 'error' && (
                <>
                    <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0"
                        style={{ backgroundImage: SPINE }}
                    />
                    <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0"
                        style={{ backgroundImage: LIGHT }}
                    />
                </>
            )}
            {blurred && state !== 'error' && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 flex items-center justify-center text-white/80"
                >
                    <EyeOff className="size-8 drop-shadow-md" />
                </div>
            )}
            {children}
        </div>
    );
}

/** A thin reading progress bar for the bottom of a cover. */
export function CoverProgress({ value }: { value: number }) {
    if (value <= 0) return null;
    return (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/30">
            <div
                className="h-full bg-primary"
                style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
            />
        </div>
    );
}
