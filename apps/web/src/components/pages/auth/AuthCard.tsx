import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { Card, CardPanel } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import type { InputProps } from '@/components/ui/input';
import { useBranding } from '@/hooks/useBranding';

export function ServerLogo({ className }: { className?: string }) {
    const { name, logoUrl } = useBranding();
    return <img src={logoUrl} alt={name ?? ''} className={className} />;
}

export function AuthCard({
    title,
    description,
    icon,
    footer,
    children,
}: {
    title: string;
    description?: string;
    icon?: ReactNode;
    footer?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
            <div className="flex flex-col items-center gap-4 text-center">
                <div className="flex size-16 items-center justify-center rounded-2xl border bg-card shadow-lg shadow-black/5 dark:shadow-black/30 [&_svg]:size-7 [&_svg]:text-primary">
                    {icon ?? <ServerLogo className="size-10" />}
                </div>
                <div className="flex flex-col gap-1.5">
                    <h1 className="font-semibold text-2xl tracking-tight">{title}</h1>
                    {description && (
                        <p className="text-balance text-muted-foreground text-sm">{description}</p>
                    )}
                </div>
            </div>
            <Card className="w-full shadow-xl shadow-black/5 dark:shadow-black/30">
                <CardPanel className="p-6">{children}</CardPanel>
            </Card>
            {footer && (
                <div className="flex flex-col items-center gap-1 text-muted-foreground text-sm">
                    {footer}
                </div>
            )}
        </div>
    );
}

export function PasswordInput(props: Omit<InputProps, 'type'>) {
    const { t } = useTranslation(['misc']);
    const [visible, setVisible] = useState(false);

    return (
        <InputGroup>
            <InputGroupAddon>
                <LockKeyhole />
            </InputGroupAddon>
            <InputGroupInput {...props} type={visible ? 'text' : 'password'} />
            <InputGroupAddon align="inline-end">
                <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={visible ? t('misc:hide_password') : t('misc:show_password')}
                    aria-pressed={visible}
                    onClick={() => setVisible((v) => !v)}
                >
                    {visible ? <EyeOff /> : <Eye />}
                </Button>
            </InputGroupAddon>
        </InputGroup>
    );
}
