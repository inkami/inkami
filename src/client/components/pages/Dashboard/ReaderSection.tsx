import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, OctagonAlert } from 'lucide-react';
import NumInput from '../../common/NumInput';
import { useApiQuery } from '../../../hooks/rq';
import { UserSettings } from '../../../../server/features/UserSettingsService';
import { LoadingDisplay } from '../../common/LoadingDisplay';

type SaveState = 'idle' | 'saving' | 'success' | 'error';

const ReaderSection = () => {
    const { t } = useTranslation(['dashboard']); // psychologisch ausradiert wtf

    const { data: settings, isLoading: isLoadingSettings } = useApiQuery<UserSettings>(
        ['usersettings'],
        '/api/v1/usersettings'
    );

    const [readerBgColor, setReaderBgColor] = useState<string>('transparent');
    const [readerContrast, setReaderContrast] = useState<number>(1);
    const [readerGrayScale, setReaderGrayScale] = useState<boolean>(false);
    const [readerBrightness, setReaderBrightness] = useState<number>(1);
    const [readerInvert, setReaderInvert] = useState<boolean>(false);

    useEffect(() => {
        if (settings?.readerBgColor != null) {
            setReaderBgColor(settings.readerBgColor);
        }
        if (settings?.readerContrast != null) {
            setReaderContrast(settings.readerContrast);
        }
        if (settings?.readerGrayScale != null) {
            setReaderGrayScale(settings.readerGrayScale);
        }
        if (settings?.readerBrightness != null) {
            setReaderBrightness(settings.readerBrightness);
        }
        if (settings?.readerInvert != null) {
            setReaderInvert(settings.readerInvert);
        }
    }, [settings]);

    const [status, setStatus] = useState<Record<string, SaveState>>({
        readerBgColor: 'idle',
        readerContrast: 'idle',
        readerGrayScale: 'idle',
        readerBrightness: 'idle',
        readerInvert: 'idle',
    });
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const saveSetting = async (key: string, value: any) => {
        setErrorMsg(null);
        setStatus((s) => ({ ...s, [key]: 'saving' }));

        try {
            const res = await fetch(`/api/v1/usersettings/${key}`, {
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

    if (isLoadingSettings) {
        return (
            <section>
                <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                    {t('dashboard:section_reader_settings')}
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
                <span className="flex items-center gap-1 ml-2 text-xs text-emerald-600">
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
                {t('dashboard:section_reader_settings')}
            </h2>

            {errorMsg && (
                <div className="alert-destructive bg-secondary/70 mb-3">
                    <OctagonAlert />
                    {t('dashboard:error_while_saving')}
                    <br />
                    {errorMsg}
                </div>
            )}

            <div className="flex flex-col gap-3">
                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 bg-secondary/70">
                    <label htmlFor="readerBgColor" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">
                                {t('dashboard:reader_background_color')}
                            </span>
                            <FieldState k="readerBgColor" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:reader_background_color_description')}
                        </p>
                    </label>

                    <input
                        id="readerBgColor"
                        type="text"
                        className="input hover:cursor-pointer"
                        value={readerBgColor}
                        onChange={(e) => {
                            const val = e.target.value;
                            setReaderBgColor(val);
                            saveSetting('readerBgColor', val);
                        }}
                        placeholder="e.g. white, #ffffff, rgb(255,255,255), transparent"
                        aria-label={t('dashboard:reader_background_color')}
                    />
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 bg-secondary/70">
                    <label htmlFor="readerGrayScale" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">{t('dashboard:reader_grayscale')}</span>
                            <FieldState k="readerGrayScale" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:reader_grayscale_description')}
                        </p>
                    </label>

                    <input
                        id="readerGrayScale"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={readerGrayScale}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setReaderGrayScale(val);
                            saveSetting('readerGrayScale', val);
                        }}
                        aria-label={t('dashboard:reader_grayscale')}
                    />
                </div>

                <div className="flex flex-col gap-3">
                    <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 bg-secondary/70">
                        <label htmlFor="readerContrast" className="cursor-pointer">
                            <div className="flex items-center gap-2">
                                <span className="font-semibold">
                                    {t('dashboard:reader_contrast')}
                                </span>
                                <FieldState k="readerContrast" />
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {t('dashboard:reader_contrast_description')}
                            </p>
                        </label>

                        <NumInput
                            id="readerContrast"
                            value={readerContrast}
                            onChange={(v) => {
                                setReaderContrast(v);
                                if (!Number.isNaN(v) && v >= 0) {
                                    saveSetting('readerContrast', v);
                                }
                            }}
                            min={0}
                            step={0.1}
                            onBlur={() => {
                                if (!Number.isNaN(readerContrast)) {
                                    saveSetting('readerContrast', readerContrast);
                                }
                            }}
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-3">
                    <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 bg-secondary/70">
                        <label htmlFor="readerBrightness" className="cursor-pointer">
                            <div className="flex items-center gap-2">
                                <span className="font-semibold">
                                    {t('dashboard:reader_brightness')}
                                </span>
                                <FieldState k="readerBrightness" />
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {t('dashboard:reader_brightness_description')}
                            </p>
                        </label>

                        <NumInput
                            id="readerBrightness"
                            value={readerBrightness}
                            onChange={(v) => {
                                setReaderBrightness(v);
                                if (!Number.isNaN(v) && v >= 0) {
                                    saveSetting('readerBrightness', v);
                                }
                            }}
                            min={0}
                            step={0.1}
                            onBlur={() => {
                                if (!Number.isNaN(readerBrightness)) {
                                    saveSetting('readerBrightness', readerBrightness);
                                }
                            }}
                        />
                    </div>
                </div>

                <div className="card flex-row items-center justify-between w-full gap-3 py-4 px-3 bg-secondary/70">
                    <label htmlFor="readerInvert" className="cursor-pointer">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold">{t('dashboard:reader_invert')}</span>
                            <FieldState k="readerInvert" />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('dashboard:reader_invert_description')}
                        </p>
                    </label>

                    <input
                        id="readerInvert"
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={readerInvert}
                        onChange={(e) => {
                            const val = e.target.checked;
                            setReaderInvert(val);
                            saveSetting('readerInvert', val);
                        }}
                        aria-label={t('dashboard:reader_invert')}
                    />
                </div>
            </div>
        </section>
    );
};

export default ReaderSection;
