import { Check, CheckIcon, Download, LoaderCircle, OctagonAlert, Trash } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import NumInput from '../../common/NumInput';
import { ServerSettings } from '../../../../server/services/settings';

type SaveState = 'idle' | 'saving' | 'success' | 'error';

const ServerSettingsSection = () => {
    const { t } = useTranslation(['common', 'dashboard']);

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

    const FieldState = ({ k }: { k: string }) => {
        const s = status[k];
        if (s === 'saving')
            return <span className="ml-2 text-xs text-muted-foreground">{t('common:saving')}</span>;
        if (s === 'success')
            return (
                <span className="flex items-center gap-1 ml-2 text-xs text-green-500">
                    <Check className="h-4 w-4" />
                    {t('common:saved')}
                </span>
            );
        if (s === 'error')
            return <span className="ml-2 text-xs text-red-600">{t('common:error')}</span>;
        return null;
    };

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
                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="concurrencyLimit" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:scan_concurrency_limit')}
                            </span>
                            <FieldState k="concurrencyLimit" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:scan_concurrency_limit_description')}
                        </p>
                    </label>

                    <NumInput
                        id="concurrencyLimit"
                        value={concurrencyLimit}
                        onChange={(v) => {
                            setConcurrencyLimit(v);
                            if (!Number.isNaN(v) && v >= 1) {
                                saveSetting('concurrencyLimit', v);
                            }
                        }}
                        min={1}
                        step={1}
                        onBlur={() => {
                            if (!Number.isNaN(concurrencyLimit) && concurrencyLimit >= 1) {
                                saveSetting('concurrencyLimit', concurrencyLimit);
                            }
                        }}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="metadataFetchConcurrency" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:metadata_fetch_concurrency')}
                            </span>
                            <FieldState k="metadataFetchConcurrency" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:metadata_fetch_concurrency_description')}
                        </p>
                    </label>

                    <NumInput
                        id="metadataFetchConcurrency"
                        value={metadataFetchConcurrency}
                        onChange={(v) => {
                            setMetadataFetchConcurrency(v);
                            if (!Number.isNaN(v) && v >= 1) {
                                saveSetting('metadataFetchConcurrency', v);
                            }
                        }}
                        min={1}
                        step={1}
                        onBlur={() => {
                            if (
                                !Number.isNaN(metadataFetchConcurrency) &&
                                metadataFetchConcurrency >= 1
                            ) {
                                saveSetting('metadataFetchConcurrency', metadataFetchConcurrency);
                            }
                        }}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="saveChapterCoversSeparately" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:save_chapter_covers_separately')}
                            </span>
                            <FieldState k="saveChapterCoversSeparately" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:save_chapter_covers_separately_description')}
                        </p>
                    </label>

                    <input
                        id="saveChapterCoversSeparately"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={saveChapterCoversSeparately}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setSaveChapterCoversSeparately(val);
                            saveSetting('saveChapterCoversSeparately', val);
                        }}
                        aria-label={t('dashboard:save_chapter_covers_separately')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="createOptimisedMangaCovers" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:create_optimised_manga_covers')}
                            </span>
                            <FieldState k="createOptimisedMangaCovers" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:create_optimised_manga_covers_description')}
                        </p>
                    </label>

                    <input
                        id="createOptimisedMangaCovers"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={createOptimisedMangaCovers}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setCreateOptimisedMangaCovers(val);
                            saveSetting('createOptimisedMangaCovers', val);
                        }}
                        aria-label={t('dashboard:create_optimised_manga_covers')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="convertUnsupportedToCbz" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:convert_unsupported_to_cbz')}
                            </span>
                            <FieldState k="convertUnsupportedToCbz" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:convert_unsupported_to_cbz_description')}
                        </p>
                    </label>

                    <input
                        id="convertUnsupportedToCbz"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={convertUnsupportedToCbz}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setConvertUnsupportedToCbz(val);
                            saveSetting('convertUnsupportedToCbz', val);
                        }}
                        aria-label={t('dashboard:convert_unsupported_to_cbz')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="deleteOriginalAfterConversion" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:delete_original_after_conversion')}
                            </span>
                            <FieldState k="deleteOriginalAfterConversion" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:delete_original_after_conversion_description')}
                        </p>
                    </label>

                    <input
                        id="deleteOriginalAfterConversion"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={deleteOriginalAfterConversion}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setDeleteOriginalAfterConversion(val);
                            saveSetting('deleteOriginalAfterConversion', val);
                        }}
                        aria-label={t('dashboard:delete_original_after_conversion')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="renameZipToCbz" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:rename_zip_to_cbz')}
                            </span>
                            <FieldState k="renameZipToCbz" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:rename_zip_to_cbz_description')}
                        </p>
                    </label>

                    <input
                        id="renameZipToCbz"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={renameZipToCbz}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setRenameZipToCbz(val);
                            saveSetting('renameZipToCbz', val);
                        }}
                        aria-label={t('dashboard:rename_zip_to_cbz')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="skipImageValidationDuringScan" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:skip_image_validation_during_scan')}
                            </span>
                            <FieldState k="skipImageValidationDuringScan" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            <Trans
                                i18nKey={'dashboard:skip_image_validation_during_scan_description'}
                                components={{ b: <span className="font-semibold" /> }}
                            />
                        </p>
                    </label>

                    <input
                        id="skipImageValidationDuringScan"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={skipImageValidationDuringScan}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setSkipImageValidationDuringScan(val);
                            saveSetting('skipImageValidationDuringScan', val);
                        }}
                        aria-label={t('dashboard:skip_image_validation_during_scan')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label>
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:delete_separate_chapter_covers')}
                            </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:delete_separate_chapter_covers_description')}
                        </p>
                    </label>

                    <button
                        className="btn-destructive"
                        onClick={
                            status.deleteChapterCovers === 'saving'
                                ? undefined
                                : deleteChapterCovers
                        }
                        disabled={status.deleteChapterCovers === 'saving'}
                        aria-label={t('dashboard:delete_separate_chapter_covers')}
                    >
                        {status.deleteChapterCovers === 'saving' ? (
                            <>
                                <LoaderCircle className="animate-spin" />
                                {t('dashboard:deleting')}
                            </>
                        ) : status.deleteChapterCovers === 'success' ? (
                            <>
                                <CheckIcon />
                                {t('dashboard:deleted')}
                            </>
                        ) : status.deleteChapterCovers === 'error' ? (
                            t('common:error')
                        ) : (
                            <>
                                <Trash />
                                {t('dashboard:delete')}
                            </>
                        )}
                    </button>
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label>
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:delete_optimised_manga_covers')}
                            </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:delete_optimised_manga_covers_description')}
                        </p>
                    </label>

                    <button
                        className="btn-destructive"
                        onClick={
                            status.deleteMangaCovers === 'saving' ? undefined : deleteMangaCovers
                        }
                        disabled={status.deleteMangaCovers === 'saving'}
                        aria-label={t('dashboard:delete_optimised_manga_covers')}
                    >
                        {status.deleteMangaCovers === 'saving' ? (
                            <>
                                <LoaderCircle className="animate-spin" />
                                {t('dashboard:deleting')}
                            </>
                        ) : status.deleteMangaCovers === 'success' ? (
                            <>
                                <CheckIcon />
                                {t('dashboard:deleted')}
                            </>
                        ) : status.deleteMangaCovers === 'error' ? (
                            t('common:error')
                        ) : (
                            <>
                                <Trash />
                                {t('dashboard:delete')}
                            </>
                        )}
                    </button>
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label htmlFor="allowUserRegistration" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:allow_user_registration')}
                            </span>
                            <FieldState k="allowUserRegistration" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:allow_user_registration_description')}
                        </p>
                    </label>

                    <input
                        id="allowUserRegistration"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={allowUserRegistration}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setAllowUserRegistration(val);
                            saveSetting('allowUserRegistration', val);
                        }}
                        aria-label={t('dashboard:allow_user_registration')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg">
                    <label>
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:download_log_file')}
                            </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:download_log_file_description')}
                        </p>
                    </label>

                    <a
                        href="/api/v1/logs/download"
                        download="inkami.log"
                        className="btn-secondary"
                        aria-label={t('dashboard:download_log_file')}
                    >
                        <Download />
                        {t('dashboard:download')}
                    </a>
                </div>
            </div>
        </section>
    );
};

export default ServerSettingsSection;
