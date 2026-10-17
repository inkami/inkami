import {
    BrushCleaning,
    ChevronDown,
    Download,
    OctagonAlert,
    Radar,
    Settings2,
    Trash,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import SettingItem, { SaveState } from '../../common/SettingItem';
import { ServerSettings } from '@inkami/shared/interfaces/ServerSettingsAttributes';

interface SettingsSectionProps {
    children?: React.ReactNode;
    icon?: React.ReactNode;
    title: string;
    isExpanded: boolean;
    onToggle: () => void;
}

const SettingsSection = ({ children, icon, title, isExpanded, onToggle }: SettingsSectionProps) => {
    const contentRef = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState<string>('0px');

    useEffect(() => {
        if (contentRef.current) {
            setHeight(isExpanded ? `${contentRef.current.scrollHeight}px` : '0px');
        }
    }, [isExpanded]);

    return (
        <div>
            <button
                className="flex items-center justify-between w-full hover:cursor-pointer py-3 px-4"
                onClick={onToggle}
            >
                <h3 className="flex items-center gap-2 font-semibold">
                    {icon}
                    {title}
                </h3>
                <div
                    className={`transition-transform duration-300 transform ${
                        isExpanded ? 'rotate-180' : 'rotate-0'
                    }`}
                >
                    <ChevronDown />
                </div>
            </button>

            <div
                ref={contentRef}
                style={{
                    maxHeight: height,
                    transition: 'max-height 0.3s ease',
                    overflow: 'hidden',
                }}
                className="px-4 flex flex-col gap-3"
            >
                {children}
            </div>
        </div>
    );
};

const ServerSettingsSection = () => {
    const { t } = useTranslation(['common', 'dashboard']);

    const [expandedId, setExpandedId] = useState<number | null>(1);

    const { data: settings, isLoading: isLoadingSettings } = useApiQuery<ServerSettings>(
        ['settings'],
        '/api/v1/settings'
    );

    const [concurrencyLimit, setConcurrencyLimit] = useState<number>(100);
    const [saveChapterCoversSeparately, setSaveChapterCoversSeparately] = useState<boolean>(false);
    const [convertUnsupportedToCbz, setConvertUnsupportedToCbz] = useState<boolean>(true);
    const [deleteOriginalAfterConversion, setDeleteOriginalAfterConversion] =
        useState<boolean>(false);
    const [renameZipToCbz, setRenameZipToCbz] = useState<boolean>(false);
    const [skipImageValidationDuringScan, setSkipImageValidationDuringScan] =
        useState<boolean>(true);
    const [metadataFetchConcurrency, setMetadataFetchConcurrency] = useState<number>(5);
    const [allowUserRegistration, setAllowUserRegistration] = useState<boolean>(false);
    const [createOptimisedMangaCovers, setCreateOptimisedMangaCovers] = useState<boolean>(false);

    useEffect(() => {
        if (settings?.concurrencyLimit != null) {
            setConcurrencyLimit(settings.concurrencyLimit);
        }
        if (settings?.saveChapterCoversSeparately != null) {
            setSaveChapterCoversSeparately(settings.saveChapterCoversSeparately);
        }
        if (settings?.convertUnsupportedToCbz != null) {
            setConvertUnsupportedToCbz(settings.convertUnsupportedToCbz);
        }
        if (settings?.deleteOriginalAfterConversion != null) {
            setDeleteOriginalAfterConversion(settings.deleteOriginalAfterConversion);
        }
        if (settings?.renameZipToCbz != null) {
            setRenameZipToCbz(settings.renameZipToCbz);
        }
        if (settings?.allowUserRegistration != null) {
            setAllowUserRegistration(settings.allowUserRegistration);
        }
        if (settings?.skipImageValidationDuringScan != null) {
            setSkipImageValidationDuringScan(settings.skipImageValidationDuringScan);
        }
        if (settings?.metadataFetchConcurrency != null) {
            setMetadataFetchConcurrency(settings.metadataFetchConcurrency);
        }
        if (settings?.createOptimisedMangaCovers != null) {
            setCreateOptimisedMangaCovers(settings.createOptimisedMangaCovers);
        }
    }, [settings]);

    const [status, setStatus] = useState<Record<string, SaveState>>({
        concurrencyLimit: 'idle',
        saveChapterCoversSeparately: 'idle',
        convertUnsupportedToCbz: 'idle',
        deleteOriginalAfterConversion: 'idle',
        renameZipToCbz: 'idle',
        skipImageValidationDuringScan: 'idle',
        metadataFetchConcurrency: 'idle',
        allowUserRegistration: 'idle',
        deleteChapterCovers: 'idle',
        deleteMangaCovers: 'idle',
        createOptimisedMangaCovers: 'idle',
    });
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const saveSetting = async (key: string, value: any) => {
        setErrorMsg(null);
        setStatus((s) => ({ ...s, [key]: 'saving' }));

        try {
            const res = await fetch(`/api/v1/settings/${key}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ value }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data?.error || `Failed to save ${key}`);
            }

            setStatus((s) => ({ ...s, [key]: 'success' }));
            setTimeout(() => {
                setStatus((s) => ({ ...s, [key]: 'idle' }));
            }, 1500);
        } catch (err: any) {
            setStatus((s) => ({ ...s, [key]: 'error' }));
            setErrorMsg(err?.message || 'Unknown error');
        }
    };

    const deleteChapterCovers = async () => {
        setErrorMsg(null);
        setStatus((s) => ({ ...s, deleteChapterCovers: 'saving' }));

        try {
            const res = await fetch(`/api/v1/scans/chaptercovers`, {
                method: 'DELETE',
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data?.error || t('dashboard:failed_to_delete_chapter_covers'));
            }

            setStatus((s) => ({ ...s, deleteChapterCovers: 'success' }));
            setTimeout(() => {
                setStatus((s) => ({ ...s, deleteChapterCovers: 'idle' }));
            }, 1500);
        } catch (err: any) {
            setStatus((s) => ({ ...s, deleteChapterCovers: 'error' }));
            setErrorMsg(err?.message || 'Unknown error');
        }
    };

    const deleteMangaCovers = async () => {
        setErrorMsg(null);
        setStatus((s) => ({ ...s, deleteMangaCovers: 'saving' }));

        try {
            const res = await fetch(`/api/v1/scans/mangacovers`, {
                method: 'DELETE',
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data?.error || t('dashboard:failed_to_delete_manga_covers'));
            }

            setStatus((s) => ({ ...s, deleteMangaCovers: 'success' }));
            setTimeout(() => {
                setStatus((s) => ({ ...s, deleteMangaCovers: 'idle' }));
            }, 1500);
        } catch (err: any) {
            setStatus((s) => ({ ...s, deleteMangaCovers: 'error' }));
            setErrorMsg(err?.message || 'Unknown error');
        }
    };

    if (isLoadingSettings) {
        return (
            <section>
                <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                    {t('dashboard:section_settings')}
                </h2>

                <LoadingDisplay />
            </section>
        );
    }

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_settings')}
            </h2>

            {errorMsg && (
                <div className="alert-destructive settings-card-bg mb-3">
                    <OctagonAlert />
                    {t('dashboard:error_while_saving')}
                    <br />
                    {errorMsg}
                </div>
            )}

            <div className="flex flex-col gap-3">
                <SettingsSection
                    icon={<Radar className="h-5 w-5" />}
                    title={t('dashboard:server_section_scan_settings')}
                    isExpanded={expandedId === 1}
                    onToggle={() => {
                        setExpandedId(expandedId === 1 ? null : 1);
                    }}
                >
                    <SettingItem
                        type="toggle"
                        id="convertUnsupportedToCbz"
                        label={t('dashboard:convert_unsupported_to_cbz')}
                        description={t('dashboard:convert_unsupported_to_cbz_description')}
                        value={convertUnsupportedToCbz}
                        onChange={(val) => {
                            setConvertUnsupportedToCbz(val);
                            saveSetting('convertUnsupportedToCbz', val);
                        }}
                        status={status.convertUnsupportedToCbz}
                    />

                    <SettingItem
                        type="toggle"
                        id="deleteOriginalAfterConversion"
                        label={t('dashboard:delete_original_after_conversion')}
                        description={t('dashboard:delete_original_after_conversion_description')}
                        value={deleteOriginalAfterConversion}
                        onChange={(val) => {
                            setDeleteOriginalAfterConversion(val);
                            saveSetting('deleteOriginalAfterConversion', val);
                        }}
                        status={status.deleteOriginalAfterConversion}
                    />

                    <SettingItem
                        type="toggle"
                        id="renameZipToCbz"
                        label={t('dashboard:rename_zip_to_cbz')}
                        description={t('dashboard:rename_zip_to_cbz_description')}
                        value={renameZipToCbz}
                        onChange={(val) => {
                            setRenameZipToCbz(val);
                            saveSetting('renameZipToCbz', val);
                        }}
                        status={status.renameZipToCbz}
                    />

                    <SettingItem
                        type="toggle"
                        id="saveChapterCoversSeparately"
                        label={t('dashboard:save_chapter_covers_separately')}
                        description={t('dashboard:save_chapter_covers_separately_description')}
                        infoLink="https://inkami.org/docs/guides/optimised_covers"
                        value={saveChapterCoversSeparately}
                        onChange={(val) => {
                            setSaveChapterCoversSeparately(val);
                            saveSetting('saveChapterCoversSeparately', val);
                        }}
                        status={status.saveChapterCoversSeparately}
                    />

                    <SettingItem
                        type="toggle"
                        id="createOptimisedMangaCovers"
                        label={t('dashboard:create_optimised_manga_covers')}
                        description={t('dashboard:create_optimised_manga_covers_description')}
                        infoLink="https://inkami.org/docs/guides/optimised_covers"
                        value={createOptimisedMangaCovers}
                        onChange={(val) => {
                            setCreateOptimisedMangaCovers(val);
                            saveSetting('createOptimisedMangaCovers', val);
                        }}
                        status={status.createOptimisedMangaCovers}
                    />

                    <SettingItem
                        type="toggle"
                        id="skipImageValidationDuringScan"
                        label={t('dashboard:skip_image_validation_during_scan')}
                        description={
                            <Trans
                                i18nKey={'dashboard:skip_image_validation_during_scan_description'}
                                components={{ b: <span className="font-semibold" /> }}
                            />
                        }
                        value={skipImageValidationDuringScan}
                        onChange={(val) => {
                            setSkipImageValidationDuringScan(val);
                            saveSetting('skipImageValidationDuringScan', val);
                        }}
                        status={status.skipImageValidationDuringScan}
                    />

                    <SettingItem
                        type="number"
                        id="concurrencyLimit"
                        label={t('dashboard:scan_concurrency_limit')}
                        description={t('dashboard:scan_concurrency_limit_description')}
                        value={concurrencyLimit}
                        onChange={(v) => {
                            setConcurrencyLimit(v);
                            if (!Number.isNaN(v) && v >= 1) {
                                saveSetting('concurrencyLimit', v);
                            }
                        }}
                        onBlur={() => {
                            if (!Number.isNaN(concurrencyLimit) && concurrencyLimit >= 1) {
                                saveSetting('concurrencyLimit', concurrencyLimit);
                            }
                        }}
                        min={1}
                        step={1}
                        status={status.concurrencyLimit}
                    />

                    <SettingItem
                        type="number"
                        id="metadataFetchConcurrency"
                        label={t('dashboard:metadata_fetch_concurrency')}
                        description={t('dashboard:metadata_fetch_concurrency_description')}
                        value={metadataFetchConcurrency}
                        onChange={(v) => {
                            setMetadataFetchConcurrency(v);
                            if (!Number.isNaN(v) && v >= 1) {
                                saveSetting('metadataFetchConcurrency', v);
                            }
                        }}
                        onBlur={() => {
                            if (
                                !Number.isNaN(metadataFetchConcurrency) &&
                                metadataFetchConcurrency >= 1
                            ) {
                                saveSetting('metadataFetchConcurrency', metadataFetchConcurrency);
                            }
                        }}
                        min={1}
                        step={1}
                        status={status.metadataFetchConcurrency}
                    />
                </SettingsSection>

                <SettingsSection
                    icon={<BrushCleaning className="h-5 w-5" />}
                    title={t('dashboard:server_section_cleanup')}
                    isExpanded={expandedId === 2}
                    onToggle={() => {
                        setExpandedId(expandedId === 2 ? null : 2);
                    }}
                >
                    <SettingItem
                        type="button"
                        label={t('dashboard:delete_separate_chapter_covers')}
                        description={t('dashboard:delete_separate_chapter_covers_description')}
                        buttonText={t('dashboard:delete')}
                        buttonVariant="destructive"
                        onClick={deleteChapterCovers}
                        disabled={status.deleteChapterCovers === 'saving'}
                        icon={<Trash />}
                        loadingText={t('dashboard:deleting')}
                        successText={t('dashboard:deleted')}
                        status={status.deleteChapterCovers}
                    />

                    <SettingItem
                        type="button"
                        label={t('dashboard:delete_optimised_manga_covers')}
                        description={t('dashboard:delete_optimised_manga_covers_description')}
                        buttonText={t('dashboard:delete')}
                        buttonVariant="destructive"
                        onClick={deleteMangaCovers}
                        disabled={status.deleteMangaCovers === 'saving'}
                        icon={<Trash />}
                        loadingText={t('dashboard:deleting')}
                        successText={t('dashboard:deleted')}
                        status={status.deleteMangaCovers}
                    />
                </SettingsSection>

                <SettingsSection
                    icon={<Settings2 className="h-5 w-5" />}
                    title={t('dashboard:server_section_other')}
                    isExpanded={expandedId === 3}
                    onToggle={() => {
                        setExpandedId(expandedId === 3 ? null : 3);
                    }}
                >
                    <SettingItem
                        type="toggle"
                        id="allowUserRegistration"
                        label={t('dashboard:allow_user_registration')}
                        description={t('dashboard:allow_user_registration_description')}
                        value={allowUserRegistration}
                        onChange={(val) => {
                            setAllowUserRegistration(val);
                            saveSetting('allowUserRegistration', val);
                        }}
                        status={status.allowUserRegistration}
                    />
                    <SettingItem
                        type="link"
                        label={t('dashboard:download_log_file')}
                        description={t('dashboard:download_log_file_description')}
                        href="/api/v1/logs/download"
                        download="inkami.log"
                        linkText={t('dashboard:download')}
                        icon={<Download />}
                    />
                </SettingsSection>
            </div>
        </section>
    );
};

export default ServerSettingsSection;
