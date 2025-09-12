import { OctagonAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ServerSettings } from '../../../../server/features/settings';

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
    }, [settings]);

    const [status, setStatus] = useState<Record<string, SaveState>>({
        concurrencyLimit: 'idle',
        saveChapterCoversSeparately: 'idle',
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

    const saveAll = async () => {
        await saveSetting('concurrencyLimit', concurrencyLimit);
        await saveSetting('saveChapterCoversSeparately', saveChapterCoversSeparately);
        await saveSetting('convertUnsupportedToCbz', convertUnsupportedToCbz);
        await saveSetting('deleteOriginalAfterConversion', deleteOriginalAfterConversion);
        await saveSetting('renameZipToCbz', renameZipToCbz);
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
                <div className="alert-destructive bg-secondary/70 mb-3">
                    <OctagonAlert />
                    {t('dashboard:error_while_saving')}
                    <br />
                    {errorMsg}
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="card bg-secondary/70 py-4 px-3 gap-1.5">
                    <label htmlFor="concurrencyLimit">
                        {t('dashboard:scan_concurrency_limit')}
                    </label>
                    <input
                        id="concurrencyLimit"
                        type="number"
                        min={1}
                        step={1}
                        className="input"
                        value={Number.isNaN(concurrencyLimit) ? '' : concurrencyLimit}
                        onChange={(e) => {
                            const val = e.target.value;
                            setConcurrencyLimit(val === '' ? NaN : Number(val));
                        }}
                        placeholder="100"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('dashboard:scan_concurrency_limit_description')}
                    </p>
                </div>

                <div className="card bg-secondary/70 py-4 px-3 gap-1.5">
                    <label htmlFor="saveChapterCoversSeparately">
                        {t('dashboard:save_chapter_covers_separately')}
                    </label>
                    <select
                        id="saveChapterCoversSeparately"
                        className="select w-full"
                        value={saveChapterCoversSeparately ? 'true' : 'false'}
                        onChange={(e) => {
                            const val = e.target.value === 'true';
                            setSaveChapterCoversSeparately(val);
                            saveSetting('saveChapterCoversSeparately', val);
                        }}
                    >
                        <option value="true">{t('common:yes')}</option>
                        <option value="false">{t('common:no')}</option>
                    </select>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('dashboard:save_chapter_covers_separately_description')}
                    </p>
                </div>

                <div className="card bg-secondary/70 py-4 px-3 gap-1.5">
                    <label htmlFor="convertUnsupportedToCbz">
                        {t('dashboard:convert_unsupported_to_cbz')}
                    </label>
                    <select
                        id="convertUnsupportedToCbz"
                        className="select w-full"
                        value={convertUnsupportedToCbz ? 'true' : 'false'}
                        onChange={(e) => {
                            const val = e.target.value === 'true';
                            setConvertUnsupportedToCbz(val);
                            saveSetting('convertUnsupportedToCbz', val);
                        }}
                    >
                        <option value="true">{t('common:yes')}</option>
                        <option value="false">{t('common:no')}</option>
                    </select>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('dashboard:convert_unsupported_to_cbz_description')}
                    </p>
                </div>

                <div className="card bg-secondary/70 py-4 px-3 gap-1.5">
                    <label htmlFor="deleteOriginalAfterConversion">
                        {t('dashboard:delete_original_after_conversion')}
                    </label>
                    <select
                        id="deleteOriginalAfterConversion"
                        className="select w-full"
                        value={deleteOriginalAfterConversion ? 'true' : 'false'}
                        onChange={(e) => {
                            const val = e.target.value === 'true';
                            setDeleteOriginalAfterConversion(val);
                            saveSetting('deleteOriginalAfterConversion', val);
                        }}
                    >
                        <option value="true">{t('common:yes')}</option>
                        <option value="false">{t('common:no')}</option>
                    </select>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('dashboard:delete_original_after_conversion_description')}
                    </p>
                </div>

                <div className="card bg-secondary/70 py-4 px-3 gap-1.5">
                    <label htmlFor="renameZipToCbz">{t('dashboard:rename_zip_to_cbz')}</label>
                    <select
                        id="renameZipToCbz"
                        className="select w-full"
                        value={renameZipToCbz ? 'true' : 'false'}
                        onChange={(e) => {
                            const val = e.target.value === 'true';
                            setRenameZipToCbz(val);
                            saveSetting('renameZipToCbz', val);
                        }}
                    >
                        <option value="true">{t('common:yes')}</option>
                        <option value="false">{t('common:no')}</option>
                    </select>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('dashboard:rename_zip_to_cbz_description')}
                    </p>
                </div>
            </div>

            {/* Save all */}
            <div className="mt-3">
                <button
                    onClick={saveAll}
                    className="btn"
                    disabled={status.concurrencyLimit === 'saving'}
                >
                    {t('common:save')}
                </button>
            </div>
        </section>
    );
};

export default ServerSettingsSection;
