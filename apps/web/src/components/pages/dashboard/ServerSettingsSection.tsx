import { useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import {
    BrushCleaning,
    CircleAlert,
    Download,
    ExternalLink,
    Radar,
    Settings2,
    Trash2,
} from 'lucide-react';
import type { ServerSettings } from '@inkami/shared/interfaces/ServerSettingsAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
                        'saveChapterCoversSeparately',
                        t('dashboard:save_chapter_covers_separately'),
                        t('dashboard:save_chapter_covers_separately_description'),
                        <GuideLink />
                    )}
                    {toggle(
                        'createOptimisedMangaCovers',
                        t('dashboard:create_optimised_manga_covers'),
                        t('dashboard:create_optimised_manga_covers_description'),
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
                        url="/api/v1/scans/chaptercovers"
                        failedMessage={t('dashboard:failed_to_delete_chapter_covers')}
                    />
                    <CleanupRow
                        label={t('dashboard:delete_optimised_manga_covers')}
                        description={t('dashboard:delete_optimised_manga_covers_description')}
                        url="/api/v1/scans/mangacovers"
                        failedMessage={t('dashboard:failed_to_delete_manga_covers')}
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
