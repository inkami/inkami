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

    useEffect(() => {
        if (settings?.concurrencyLimit != null) {
            setConcurrencyLimit(settings.concurrencyLimit);
        }
    }, [settings]);

    const [status, setStatus] = useState<Record<string, SaveState>>({
        concurrencyLimit: 'idle',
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
                    Error while saving:
                    <br />
                    {errorMsg}
                </div>
            )}

            <div className="card bg-secondary/70 py-4 px-3 gap-1.5">
                <label htmlFor="concurrencyLimit">Scan Concurrency limit</label>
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
                    Higher number of concurrent tasks result in faster scanning, but may increase
                    resource usage.
                </p>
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
