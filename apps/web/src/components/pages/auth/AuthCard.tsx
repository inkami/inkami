import type { ReactNode } from 'react';
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card';

/** Centered card with the Inkami logo, used by the login and register pages. */
export function AuthCard({
    title,
    description,
    children,
}: {
    title: string;
    description?: string;
    children: ReactNode;
}) {
    return (
        <div className="flex min-h-[70dvh] items-center justify-center">
            <Card className="w-full max-w-sm">
                <CardHeader className="items-center text-center">
                    <img src="/api/v1/logo" alt="" className="mx-auto mb-2 size-14" />
                    <CardTitle className="text-2xl">{title}</CardTitle>
                    {description && <CardDescription>{description}</CardDescription>}
                </CardHeader>
                <CardPanel>{children}</CardPanel>
            </Card>
        </div>
    );
}
