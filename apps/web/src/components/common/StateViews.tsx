import type { ReactNode } from 'react';
import { CircleAlert, SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui/spinner';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { cn } from '@/lib/utils';

export function LoadingState({ label, className }: { label?: string; className?: string }) {
    return (
        <div
            className={cn(
                'flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground',
                className
            )}
            role="status"
        >
            <Spinner className="size-6" />
            {label && <span className="text-sm">{label}</span>}
        </div>
    );
}

export function EmptyState({
    title,
    description,
    icon = <SearchX />,
    children,
}: {
    title: string;
    description?: ReactNode;
    icon?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <Empty>
            <EmptyHeader>
                <EmptyMedia variant="icon">{icon}</EmptyMedia>
                <EmptyTitle>{title}</EmptyTitle>
                {description && <EmptyDescription>{description}</EmptyDescription>}
            </EmptyHeader>
            {children && <EmptyContent>{children}</EmptyContent>}
        </Empty>
    );
}

export function ErrorState({ error, children }: { error: unknown; children?: ReactNode }) {
    const { t } = useTranslation(['common']);
    const message = error instanceof Error ? error.message : String(error);
    return (
        <EmptyState
            title={t('common:something_went_wrong')}
            description={message}
            icon={<CircleAlert />}
        >
            {children}
        </EmptyState>
    );
}
