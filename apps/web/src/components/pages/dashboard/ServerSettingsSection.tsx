import { useRef, useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import {
    BrushCleaning,
    CircleAlert,
    Download,
    ExternalLink,
    ImageUp,
    Palette,
    Radar,
    RotateCcw,
    Settings2,
    Trash2,
} from 'lucide-react';
import type { ServerSettings } from '@inkami/shared/interfaces/ServerSettingsAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { useBranding, useUpdateBranding } from '@/hooks/useBranding';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    NumberField,
    NumberFieldDecrement,
    NumberFieldGroup,
    NumberFieldIncrement,
    NumberFieldInput,
} from '@/components/ui/number-field';
import { Switch } from '@/components/ui/switch';
import { toastManager } from '@/components/ui/toast';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { ConfirmActionDialog } from '@/components/pages/settings/ConfirmActionDialog';
import {
    SettingsCard,
    SettingsHeader,
    SettingsRow,
} from '@/components/pages/settings/SettingsCard';
import { SaveIndicator, useSettingSaver } from '@/components/pages/settings/useSettingSaver';

const KEY = ['settings'];
const COVERS_GUIDE = 'https://inkami.org/docs/guides/optimised_covers';

type ToggleKey = {
    [K in keyof ServerSettings]-?: ServerSettings[K] extends boolean | undefined ? K : never;
}[keyof ServerSettings];
type NumberKey = 'concurrencyLimit' | 'metadataFetchConcurrency';

function GuideLink() {
    return (
        <a
            href={COVERS_GUIDE}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex text-muted-foreground hover:text-foreground"
            aria-label={COVERS_GUIDE}
        >
            <ExternalLink className="size-3.5" />
        </a>
    );
}

function CleanupRow({
    label,
    description,
    url,
    failedMessage,
}: {
    label: string;
    description: string;
    url: string;
    failedMessage: string;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const [confirming, setConfirming] = useState(false);
    const mutation = useMutation({
        mutationFn: () => api.delete(url),
        onSuccess: () => toastManager.add({ type: 'success', title: t('dashboard:deleted') }),
        onError: (err) =>
            toastManager.add({
                type: 'error',
                title: failedMessage,
                description: err.message,
            }),
    });

    return (
        <SettingsRow label={label} description={description}>
            <Button
                variant="destructive-outline"
                loading={mutation.isPending}
                onClick={() => setConfirming(true)}
            >
                <Trash2 />
                {t('dashboard:delete')}
            </Button>
            <ConfirmActionDialog
                open={confirming}
                onOpenChange={setConfirming}
                title={label}
                description={description}
                confirmLabel={t('dashboard:delete')}
                onConfirm={() => mutation.mutate()}
            />
        </SettingsRow>
    );
}

function LogoRow() {
    const { t } = useTranslation(['dashboard', 'common']);
    const { logoUrl, logoVersion } = useBranding();
    const updateBranding = useUpdateBranding();
    const input = useRef<HTMLInputElement>(null);
    const onError = (err: Error) =>
        toastManager.add({ type: 'error', title: t('common:error'), description: err.message });

    const upload = useMutation({
        mutationFn: (file: File) => {
            const form = new FormData();
            form.append('logo', file);
            return api.upload<{ logoVersion: number }>('/api/v1/logo', 'PUT', form);
        },
        onSuccess: ({ logoVersion }) => updateBranding({ logoVersion }),
        onError,
    });
    const reset = useMutation({
        mutationFn: () => api.delete('/api/v1/logo'),
        onSuccess: () => updateBranding({ logoVersion: null }),
        onError,
    });

    return (
        <SettingsRow
            label={t('dashboard:server_logo')}
            description={t('dashboard:server_logo_description')}
        >
            <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-lg" />
            <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    if (!file.type.startsWith('image/')) {
                        onError(new Error(t('dashboard:only_images_allowed')));
                        return;
                    }
                    upload.mutate(file);
                }}
            />
            <Button
                variant="outline"
                loading={upload.isPending}
                onClick={() => input.current?.click()}
            >
                <ImageUp />
                {t('dashboard:upload_logo')}
            </Button>
            {logoVersion !== null && (
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('dashboard:reset_logo')}
                    loading={reset.isPending}
                    onClick={() => reset.mutate()}
                >
                    <RotateCcw />
                </Button>
            )}
        </SettingsRow>
    );
}

async function downloadLog() {
    const text = await api.get<string>('/api/v1/logs/download');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'inkami.log' });
    a.click();
    URL.revokeObjectURL(url);
}

function ServerSettingsForm({ initial }: { initial: ServerSettings }) {
    const { t } = useTranslation(['dashboard', 'common']);
    const [settings, setSettings] = useState(initial);
    const { save, states, error } = useSettingSaver<ServerSettings>('/api/v1/settings', KEY);
    const logDownload = useMutation({
        mutationFn: downloadLog,
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const updateBranding = useUpdateBranding();
    const savedName = useRef(initial.serverName);
    const saveServerName = async () => {
        const name = settings.serverName.trim();
        if (!name || name === savedName.current) {
            setSettings((s) => ({ ...s, serverName: savedName.current }));
            return;
        }
        setSettings((s) => ({ ...s, serverName: name }));
        if (await save('serverName', name)) {
            savedName.current = name;
            updateBranding({ name });
        }
    };

    const toggle = (key: ToggleKey, label: string, description: ReactNode, extra?: ReactNode) => (
        <SettingsRow
            htmlFor={`setting-${key}`}
            label={
                <>
                    {label}
                    {extra}
                </>
            }
            description={description}
            status={<SaveIndicator state={states[key]} />}
        >
            <Switch
                id={`setting-${key}`}
                checked={!!settings[key]}
                onCheckedChange={(value) => {
                    setSettings((s) => ({ ...s, [key]: value }));
                    void save(key, value);
                }}
            />
        </SettingsRow>
    );

    const number = (key: NumberKey, label: string, description: string) => (
        <SettingsRow
            label={label}
            description={description}
            status={<SaveIndicator state={states[key]} />}
        >
            <NumberField
                className="w-32"
                min={1}
                step={1}
                value={settings[key] ?? null}
                onValueChange={(value) => setSettings((s) => ({ ...s, [key]: value ?? 1 }))}
                onValueCommitted={(value) => {
                    if (value != null && value >= 1) void save(key, value);
                }}
                aria-label={label}
            >
                <NumberFieldGroup>
                    <NumberFieldDecrement />
                    <NumberFieldInput />
                    <NumberFieldIncrement />
                </NumberFieldGroup>
            </NumberField>
        </SettingsRow>
    );

    return (
        <>
            {error && (
                <Alert variant="error">
                    <CircleAlert />
                    <AlertDescription>
                        {t('dashboard:error_while_saving')} {error}
                    </AlertDescription>
                </Alert>
            )}

            <SettingsCard icon={<Palette />} title={t('dashboard:server_section_branding')}>
                <div>
                    <SettingsRow
                        htmlFor="setting-serverName"
                        label={t('dashboard:server_name')}
                        description={t('dashboard:server_name_description')}
                        status={<SaveIndicator state={states.serverName} />}
                    >
                        <Input
                            id="setting-serverName"
                            className="w-56"
                            maxLength={64}
                            value={settings.serverName}
                            onChange={(e) =>
                                setSettings((s) => ({ ...s, serverName: e.target.value }))
                            }
                            onBlur={() => void saveServerName()}
                            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        />
                    </SettingsRow>
                    <LogoRow />
                </div>
            </SettingsCard>

            <SettingsCard icon={<Radar />} title={t('dashboard:server_section_scan_settings')}>
                <div>
                    {toggle(
                        'convertUnsupportedToCbz',
                        t('dashboard:convert_unsupported_to_cbz'),
                        t('dashboard:convert_unsupported_to_cbz_description')
                    )}
                    {toggle(
                        'deleteOriginalAfterConversion',
                        t('dashboard:delete_original_after_conversion'),
                        t('dashboard:delete_original_after_conversion_description')
                    )}
                    {toggle(
                        'renameZipToCbz',
                        t('dashboard:rename_zip_to_cbz'),
                        t('dashboard:rename_zip_to_cbz_description')
                    )}
                    {toggle(
                        'saveBookCoversSeparately',
                        t('dashboard:save_chapter_covers_separately'),
                        t('dashboard:save_chapter_covers_separately_description'),
                        <GuideLink />
                    )}
                    {toggle(
                        'createOptimisedSeriesCovers',
                        t('dashboard:create_optimised_series_covers'),
                        t('dashboard:create_optimised_series_covers_description'),
                        <GuideLink />
                    )}
                    {toggle(
                        'skipImageValidationDuringScan',
                        t('dashboard:skip_image_validation_during_scan'),
                        <Trans
                            i18nKey="dashboard:skip_image_validation_during_scan_description"
                            components={{ b: <span className="font-semibold text-foreground" /> }}
                        />
                    )}
                    {number(
                        'concurrencyLimit',
                        t('dashboard:scan_concurrency_limit'),
                        t('dashboard:scan_concurrency_limit_description')
                    )}
                    {number(
                        'metadataFetchConcurrency',
                        t('dashboard:metadata_fetch_concurrency'),
                        t('dashboard:metadata_fetch_concurrency_description')
                    )}
                </div>
            </SettingsCard>

            <SettingsCard icon={<Settings2 />} title={t('dashboard:server_section_other')}>
                <div>
                    {toggle(
                        'allowUserRegistration',
                        t('dashboard:allow_user_registration'),
                        t('dashboard:allow_user_registration_description')
                    )}
                    <SettingsRow
                        label={t('dashboard:download_log_file')}
                        description={t('dashboard:download_log_file_description')}
                    >
                        <Button
                            variant="outline"
                            loading={logDownload.isPending}
                            onClick={() => logDownload.mutate()}
                        >
                            <Download />
                            {t('dashboard:download')}
                        </Button>
                    </SettingsRow>
                </div>
            </SettingsCard>

            <SettingsCard icon={<BrushCleaning />} title={t('dashboard:server_section_cleanup')}>
                <div>
                    <CleanupRow
                        label={t('dashboard:delete_separate_chapter_covers')}
                        description={t('dashboard:delete_separate_chapter_covers_description')}
                        url="/api/v1/scans/bookcovers"
                        failedMessage={t('dashboard:failed_to_delete_chapter_covers')}
                    />
                    <CleanupRow
                        label={t('dashboard:delete_optimised_series_covers')}
                        description={t('dashboard:delete_optimised_series_covers_description')}
                        url="/api/v1/scans/seriescovers"
                        failedMessage={t('dashboard:failed_to_delete_series_covers')}
                    />
                </div>
            </SettingsCard>
        </>
    );
}

export function ServerSettingsSection() {
    const { t } = useTranslation(['dashboard']);
    const { data, isLoading, error } = useApiQuery<ServerSettings>(KEY, '/api/v1/settings');

    return (
        <>
            <SettingsHeader
                title={t('dashboard:section_settings')}
                description={t('dashboard:server_settings_description')}
            />
            {isLoading ? (
                <LoadingState />
            ) : error || !data ? (
                <ErrorState error={error ?? 'Not found'} />
            ) : (
                <ServerSettingsForm initial={data} />
            )}
        </>
    );
}
