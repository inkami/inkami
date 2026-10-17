import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';

export function SettingsHeader({ title, description }: { title: string; description?: string }) {
    return (
        <header className="flex flex-col gap-1">
            <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">{title}</h1>
            {description && <p className="text-muted-foreground">{description}</p>}
        </header>
    );
}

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
        <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between not-last:border-b">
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

export function SidebarNav({ children }: { children: ReactNode }) {
    return (
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:flex-col md:overflow-visible md:rounded-3xl md:border md:bg-card/60 md:p-2">
            {children}
        </nav>
    );
}

export function SidebarNavItem({
    to,
    icon,
    children,
}: {
    to: string;
    icon: ReactNode;
    children: ReactNode;
}) {
    return (
        <NavLink
            to={to}
            replace
            className={({ isActive }) =>
                cn(
                    'flex h-10 shrink-0 items-center gap-2.5 rounded-full px-4 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0',
                    isActive
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )
            }
        >
            {icon}
            {children}
        </NavLink>
    );
}
