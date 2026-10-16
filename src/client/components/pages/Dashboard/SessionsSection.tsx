import { Computer, Glasses, ScreenShareOff, Smartphone, Tablet } from 'lucide-react';
import { useApiQuery } from '../../../hooks/rq';
import { RefreshTokensAttributes } from '../../../../common/interfaces/RefreshTokenAttributes';
import { UAParser } from 'ua-parser-js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';

// e.g. `Inkami-iOS/0.1.0 (iPad; iPadOS 27.0; iPad16,3)`, also used when running on a Mac or Apple Vision
function parseAppUserAgent(userAgent: string) {
    const match = /^Inkami-iOS\/(\S+)(?: \(([^;)]+); ([^;)]+?)(?:; ([^)]+))?\))?/.exec(userAgent);
    if (match) {
        return { appVersion: match[1], device: match[2], system: match[3] };
    }
    if (/^Inkami\/\S+ CFNetwork\//.test(userAgent)) {
        return { appVersion: undefined, device: undefined, system: undefined };
    }
    return null;
}

function appDeviceType(device?: string) {
    if (device === 'iPad') return 'tablet';
    if (device === 'Mac') return 'desktop';
    if (device === 'Apple Vision') return 'xr';
    return 'mobile';
}

const SessionDisplay = ({ session }: { session: RefreshTokensAttributes }) => {
    const { t } = useTranslation(['dashboard']);

    const queryClient = useQueryClient();
    const parsedUA = UAParser(session.user_agent);
    const app = parseAppUserAgent(session.user_agent ?? '');

    const deviceType = app ? appDeviceType(app.device) : parsedUA?.device?.type;
    const deviceIcon =
        deviceType === 'mobile' ? (
            <Smartphone />
        ) : deviceType === 'tablet' ? (
            <Tablet />
        ) : deviceType === 'xr' ? (
            <Glasses />
        ) : (
            <Computer />
        );

    let title: string;
    let subtitle: string;
    if (app) {
        title = [t('dashboard:inkami_app'), app.device].filter(Boolean).join(', ');
        subtitle = [app.appVersion && `v${app.appVersion}`, app.system ?? 'iOS', session.ip]
            .filter(Boolean)
            .join(', ');
    } else {
        title =
            [parsedUA?.device?.model, parsedUA?.device?.vendor].filter(Boolean).join(', ') ||
            t('dashboard:unknown_device');
        const browserInfo = parsedUA?.browser?.name
            ? parsedUA?.browser?.name + ' ' + parsedUA?.browser?.version
            : t('dashboard:unknown_browser');
        const osInfo = parsedUA?.os?.name
            ? parsedUA?.os?.name + ' ' + parsedUA?.os?.version
            : t('dashboard:unknown_os');
        subtitle = browserInfo + ', ' + osInfo + ', ' + session.ip;
    }

    const revokeSession = useMutation({
        mutationFn: async () => {
            await fetch(`/api/v1/sessions/${session.id}`, {
                method: 'DELETE',
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['sessions'] });
        },
    });

    return (
        <div className="card p-4 gap-0 settings-card-bg flex flex-row items-center justify-between">
            <div className="flex items-center gap-5">
                {deviceIcon}
                <div className="flex flex-col">
                    <span className="font-semibold">{title}</span>
                    <span className="text-sm text-muted-foreground">{subtitle}</span>
                </div>
            </div>
            <button
                className="btn-destructive"
                title={t('dashboard:revoke_session')}
                onClick={() => revokeSession.mutate()}
            >
                <ScreenShareOff />
                <span className="hidden md:inline">{t('dashboard:revoke_session')}</span>
            </button>
        </div>
    );
};

const SessionsSection = () => {
    const { t } = useTranslation(['common', 'dashboard']);

    const {
        data: sessions,
        isLoading,
        error,
    } = useApiQuery<RefreshTokensAttributes[]>(['sessions'], '/api/v1/sessions');

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_sessions')}
            </h2>

            <div className="grid gap-4">
                {isLoading && <LoadingDisplay />}
                {error && <ErrorDisplay error={t('dashboard:error_loading_sessions')} />}
                {sessions &&
                    sessions.map((session) => (
                        <SessionDisplay key={session.id} session={session} />
                    ))}
            </div>
        </section>
    );
};

export default SessionsSection;
