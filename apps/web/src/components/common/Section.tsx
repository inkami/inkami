import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A titled page section with optional actions on the right. */
export function Section({
    title,
    icon,
    actions,
    className,
    children,
}: {
    title: ReactNode;
    icon?: ReactNode;
    actions?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section className={cn('flex flex-col gap-4', className)}>
            <header className="flex min-h-9 items-center justify-between gap-3">
                <h2 className="flex items-center gap-2.5 font-semibold text-xl tracking-tight [&_svg]:size-5 [&_svg]:text-muted-foreground">
                    {icon}
                    {title}
                </h2>
                {actions && <div className="flex items-center gap-2">{actions}</div>}
            </header>
            {children}
        </section>
    );
}
