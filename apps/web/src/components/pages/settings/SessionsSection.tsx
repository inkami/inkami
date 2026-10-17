import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { UAParser } from 'ua-parser-js';
import {
    Computer,
    Glasses,
    MonitorSmartphone,
    ScreenShareOff,
    Smartphone,
    Tablet,
} from 'lucide-react';
import type { RefreshTokensAttributes } from '@inkami/shared/interfaces/RefreshTokenAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Button } from '@/components/ui/button';
import { toastManager } from '@/components/ui/toast';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { SettingsCard, SettingsHeader } from './SettingsCard';

const KEY = ['sessions'];

// e.g. `Inkami-iOS/0.1.0 (iPad; iPadOS 27.0; iPad16,3)`, also used when running on a Mac or Apple Vision
function parseAppUserAgent(userAgent: string) {
    const match = /^Inkami-iOS\/(\S+)(?: \(([^;)]+); ([^;)]+?)(?:; ([^)]+))?\))?/.exec(userAgent);
    if (match) return { appVersion: match[1], device: match[2], system: match[3] };
    if (/^Inkami\/\S+ CFNetwork\//.test(userAgent))
        return { appVersion: undefined, device: undefined, system: undefined };
    return null;
}

function appDeviceType(device?: string) {
    if (device === 'iPad') return 'tablet';
    if (device === 'Mac') return 'desktop';
    if (device === 'Apple Vision') return 'xr';
    return 'mobile';
}

function describeSession(session: RefreshTokensAttributes, t: (key: string) => string) {
    const userAgent = session.user_agent ?? '';
    const app = parseAppUserAgent(userAgent);
    if (app) {
        return {
            type: appDeviceType(app.device),
            title: [t('dashboard:inkami_app'), app.device].filter(Boolean).join(', '),
            subtitle: [app.appVersion && `v${app.appVersion}`, app.system ?? 'iOS', session.ip]
                .filter(Boolean)
                .join(' · '),
        };
    }
    const ua = UAParser(userAgent);
    const browser = ua.browser.name
        ? `${ua.browser.name} ${ua.browser.version ?? ''}`.trim()
        : t('dashboard:unknown_browser');
    const os = ua.os.name
        ? `${ua.os.name} ${ua.os.version ?? ''}`.trim()
        : t('dashboard:unknown_os');
    return {
        type: ua.device.type,
        title:
            [ua.device.model, ua.device.vendor].filter(Boolean).join(', ') ||
            (ua.browser.name ? `${browser} · ${os}` : t('dashboard:unknown_device')),
        subtitle: [ua.device.model ? browser : null, ua.device.model ? os : null, session.ip]
            .filter(Boolean)
            .join(' · '),
    };
}

const ICONS: Record<string, typeof Computer> = {
    mobile: Smartphone,
    tablet: Tablet,
    xr: Glasses,
};

function SessionRow({ session }: { session: RefreshTokensAttributes }) {
    const { t, i18n } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const { type, title, subtitle } = describeSession(session, t);
    const Icon = (type && ICONS[type]) || Computer;

    const revoke = useMutation({
        mutationFn: () => api.delete(`/api/v1/sessions/${session.id}`),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: KEY }),
        onError: (err: Error) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    return (
        <li className="flex items-center gap-4 px-3 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary">
                <Icon className="size-4.5" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2 font-medium">
                    <span className="truncate">{title}</span>
                    {session.current && (
                        <span className="shrink-0 rounded-full bg-success/12 px-2 py-0.5 font-medium text-[0.6875rem] text-success-foreground">
                            {t('dashboard:this_device')}
                        </span>
                    )}
                </span>
                <span className="truncate text-muted-foreground text-xs">
                    {[
                        subtitle,
                        new Date(session.issued_at).toLocaleDateString(i18n.resolvedLanguage, {
                            dateStyle: 'medium',
                        }),
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                </span>
            </div>
            {!session.current && (
                <Button
                    variant="destructive-outline"
                    size="sm"
                    className="rounded-full"
                    loading={revoke.isPending}
                    onClick={() => revoke.mutate()}
                    aria-label={t('dashboard:revoke_session')}
                >
                    <ScreenShareOff />
                    <span className="max-sm:hidden">{t('dashboard:revoke_session')}</span>
                </Button>
            )}
        </li>
    );
}

export function SessionsSection() {
    const { t } = useTranslation(['dashboard']);
    const {
        data: sessions,
        isLoading,
        error,
    } = useApiQuery<RefreshTokensAttributes[]>(KEY, '/api/v1/sessions');
    // The current device first, then the most recently signed in.
    const sorted = [...(sessions ?? [])].sort(
        (a, b) =>
            Number(!!b.current) - Number(!!a.current) ||
            new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime()
    );

    return (
        <>
            <SettingsHeader title={t('dashboard:section_sessions')} />
            {isLoading ? (
                <LoadingState />
            ) : error ? (
                <ErrorState error={t('dashboard:error_loading_sessions')} />
            ) : !sorted.length ? (
                <EmptyState title={t('dashboard:section_sessions')} icon={<MonitorSmartphone />} />
            ) : (
                <SettingsCard className="gap-0 p-2 sm:p-2">
                    <ul className="divide-y">
                        {sorted.map((session) => (
                            <SessionRow key={session.id} session={session} />
                        ))}
                    </ul>
                </SettingsCard>
            )}
        </>
    );
}
