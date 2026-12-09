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
        <div className="flex w-full max-w-sm flex-col items-center gap-5">
            <div className="flex flex-col items-center gap-3 text-center">
                <div className="flex size-10 items-center justify-center [&_svg]:size-6 [&_svg]:text-muted-foreground">
                    {icon ?? <ServerLogo className="size-8" />}
                </div>
                <div className="flex flex-col gap-1">
                    <h1 className="font-medium text-lg">{title}</h1>
                    {description && (
                        <p className="text-balance text-muted-foreground text-sm">{description}</p>
                    )}
                </div>
            </div>
            <Card className="w-full shadow-none">
                <CardPanel className="p-5">{children}</CardPanel>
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
