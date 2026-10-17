import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The heading of a settings section, above its cards. */
export function SettingsHeader({ title, description }: { title: string; description?: string }) {
    return (
        <header className="flex flex-col gap-1">
            <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">{title}</h1>
            {description && <p className="text-muted-foreground">{description}</p>}
        </header>
    );
}

/** A rounded group of settings, optionally with a title, description and header action. */
export function SettingsCard({
    title,
    description,
    icon,
    action,
    className,
    children,
}: {
    title?: ReactNode;
    description?: ReactNode;
    icon?: ReactNode;
    action?: ReactNode;
    className?: string;
    children?: ReactNode;
}) {
    return (
        <section
            className={cn(
                'flex flex-col gap-4 rounded-3xl border bg-card/60 p-5 sm:p-6',
                className
            )}
        >
            {(title || description || action) && (
                <header className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 flex-col gap-1">
                        {title && (
                            <h2 className="flex items-center gap-2 font-semibold [&_svg]:size-4.5 [&_svg]:text-muted-foreground">
                                {icon}
                                {title}
                            </h2>
                        )}
                        {description && (
                            <p className="text-pretty text-muted-foreground text-sm">
                                {description}
                            </p>
                        )}
                    </div>
                    {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
                </header>
            )}
            {children}
        </section>
    );
}

/** One labelled setting with its control on the right; rows inside a card are divided. */
export function SettingsRow({
    label,
    description,
    htmlFor,
    status,
    children,
}: {
    label: ReactNode;
    description?: ReactNode;
    htmlFor?: string;
    status?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between [&:not(:last-child)]:border-b">
            <label htmlFor={htmlFor} className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2 font-medium text-sm">
                    {label}
                    {status}
                </span>
                {description && (
                    <span className="text-pretty text-muted-foreground text-sm">{description}</span>
                )}
            </label>
            <div className="flex shrink-0 items-center gap-2">{children}</div>
        </div>
    );
}
