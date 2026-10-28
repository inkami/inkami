import { cn } from '@/lib/utils';

export function Backdrop({ src, className }: { src: string; className?: string }) {
    return (
        <div
            aria-hidden
            className={cn(
                'pointer-events-none absolute -top-[calc(env(safe-area-inset-top)+5.75rem)] left-1/2 -z-10 h-121 w-screen -translate-x-1/2 overflow-hidden mask-b-from-30% mask-b-to-100% md:-top-[calc(env(safe-area-inset-top)+6.25rem)] md:h-137',
                className
            )}
        >
            <img
                src={src}
                alt=""
                className="size-full scale-125 object-cover opacity-45 blur-3xl saturate-150 dark:opacity-35"
            />
            <div className="absolute inset-0 bg-linear-to-b from-background/10 to-background/70" />
        </div>
    );
}
