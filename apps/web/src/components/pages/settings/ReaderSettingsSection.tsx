import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { Check, CircleAlert, Square, SquareDashed } from 'lucide-react';
import type { UserSettings } from '@inkami/shared/interfaces/UserSettingsAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Popover, PopoverPopup, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { SettingsCard, SettingsHeader, SettingsRow } from './SettingsCard';

type Key = keyof UserSettings;
type SaveState = 'saving' | 'saved' | 'error';

const DEFAULTS: UserSettings = {
    readerBgColor: 'transparent',
    readerGrayScale: false,
    readerContrast: 1,
    readerBrightness: 1,
    readerInvert: false,
};

/** Saves each setting on its own as it changes and tracks how each save went. */
function useSettingSaver() {
    const queryClient = useQueryClient();
    const [states, setStates] = useState<Partial<Record<Key, SaveState>>>({});
    const [error, setError] = useState<string | null>(null);
    const timers = useRef<Partial<Record<Key, ReturnType<typeof setTimeout>>>>({});

    useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

    const save = async <K extends Key>(key: K, value: UserSettings[K]) => {
        clearTimeout(timers.current[key]);
        setStates((s) => ({ ...s, [key]: 'saving' }));
        setError(null);
        try {
            await api.put(`/api/v1/usersettings/${key}`, { value });
            queryClient.setQueryData<UserSettings>(['usersettings'], (old) =>
                old ? { ...old, [key]: value } : old
            );
            setStates((s) => ({ ...s, [key]: 'saved' }));
            timers.current[key] = setTimeout(
                () => setStates((s) => ({ ...s, [key]: undefined })),
                1500
            );
        } catch (err) {
            setStates((s) => ({ ...s, [key]: 'error' }));
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    return { save, states, error };
}

function SaveIndicator({ state }: { state?: SaveState }) {
    const { t } = useTranslation(['common']);
    if (state === 'saving') return <Spinner className="size-3.5 text-muted-foreground" />;
    if (state === 'saved')
        return (
            <span className="inline-flex items-center gap-1 font-normal text-success-foreground text-xs">
                <Check className="size-3.5" />
                {t('common:saved')}
            </span>
        );
    if (state === 'error')
        return (
            <span className="font-normal text-destructive-foreground text-xs">
                {t('common:error')}
            </span>
        );
    return null;
}

/** A swatch that opens a picker; "transparent" leaves the page background showing. */
function ColorPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const transparent = value === 'transparent';
    return (
        <div className="flex items-center gap-1 rounded-full border bg-background p-1 ps-1">
            <Popover>
                <PopoverTrigger
                    render={
                        <button
                            type="button"
                            className="size-7 shrink-0 rounded-full border outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            style={
                                transparent
                                    ? {
                                          backgroundImage:
                                              'repeating-conic-gradient(var(--color-muted) 0% 25%, transparent 0% 50%)',
                                          backgroundSize: '10px 10px',
                                      }
                                    : { backgroundColor: value }
                            }
                            aria-label={value}
                        />
                    }
                />
                <PopoverPopup className="w-auto p-3">
                    <HexColorPicker color={transparent ? '#000000' : value} onChange={onChange} />
                </PopoverPopup>
            </Popover>
            {transparent ? (
                <span className="w-20 px-1 font-mono text-muted-foreground text-sm">
                    transparent
                </span>
            ) : (
                <HexColorInput
                    color={value}
                    onChange={onChange}
                    prefixed
                    className="w-20 bg-transparent px-1 font-mono text-sm uppercase outline-none"
                />
            )}
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full"
                onClick={() => onChange(transparent ? '#000000' : 'transparent')}
                aria-label={transparent ? 'Solid color' : 'Transparent'}
                title={transparent ? 'Solid color' : 'Transparent'}
            >
                {transparent ? <Square /> : <SquareDashed />}
            </Button>
        </div>
    );
}

function FactorSlider({
    value,
    onChange,
    onCommit,
    label,
}: {
    value: number;
    onChange: (value: number) => void;
    onCommit: (value: number) => void;
    label: string;
}) {
    const pick = (v: number | readonly number[]) => (Array.isArray(v) ? v[0] : (v as number));
    return (
        <div className="flex w-full items-center gap-3 sm:w-64">
            <Slider
                min={0}
                max={2}
                step={0.05}
                value={value}
                onValueChange={(v) => onChange(pick(v))}
                onValueCommitted={(v) => onCommit(pick(v))}
                className="flex-1"
                aria-label={label}
            />
            <span className="w-12 rounded-full bg-secondary py-0.5 text-center font-medium text-xs tabular-nums">
                {Math.round(value * 100)}%
            </span>
        </div>
    );
}

function ReaderSettingsForm({ initial }: { initial: UserSettings }) {
    const { t } = useTranslation(['dashboard']);
    const [settings, setSettings] = useState(initial);
    const { save, states, error } = useSettingSaver();

    const set = <K extends Key>(key: K, value: UserSettings[K], persist = true) => {
        setSettings((s) => ({ ...s, [key]: value }));
        if (persist) void save(key, value);
    };

    // Debounced so dragging through the color picker does not send a request per pixel.
    const colorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(colorTimer.current), []);
    const setColor = (value: string) => {
        set('readerBgColor', value, false);
        clearTimeout(colorTimer.current);
        colorTimer.current = setTimeout(() => void save('readerBgColor', value), 400);
    };

    const filter = [
        settings.readerGrayScale && 'grayscale(1)',
        settings.readerInvert && 'invert(1)',
        `contrast(${settings.readerContrast})`,
        `brightness(${settings.readerBrightness})`,
    ]
        .filter(Boolean)
        .join(' ');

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

            <div className="grid items-start gap-6 lg:grid-cols-[1fr_14rem]">
                <SettingsCard>
                    <div>
                        <SettingsRow
                            label={t('dashboard:reader_background_color')}
                            description={t('dashboard:reader_background_color_description')}
                            status={<SaveIndicator state={states.readerBgColor} />}
                        >
                            <ColorPicker value={settings.readerBgColor} onChange={setColor} />
                        </SettingsRow>
                        <SettingsRow
                            label={t('dashboard:reader_contrast')}
                            description={t('dashboard:reader_contrast_description')}
                            status={<SaveIndicator state={states.readerContrast} />}
                        >
                            <FactorSlider
                                value={settings.readerContrast}
                                onChange={(v) => set('readerContrast', v, false)}
                                onCommit={(v) => set('readerContrast', v)}
                                label={t('dashboard:reader_contrast')}
                            />
                        </SettingsRow>
                        <SettingsRow
                            label={t('dashboard:reader_brightness')}
                            description={t('dashboard:reader_brightness_description')}
                            status={<SaveIndicator state={states.readerBrightness} />}
                        >
                            <FactorSlider
                                value={settings.readerBrightness}
                                onChange={(v) => set('readerBrightness', v, false)}
                                onCommit={(v) => set('readerBrightness', v)}
                                label={t('dashboard:reader_brightness')}
                            />
                        </SettingsRow>
                        <SettingsRow
                            htmlFor="reader-grayscale"
                            label={t('dashboard:reader_grayscale')}
                            description={t('dashboard:reader_grayscale_description')}
                            status={<SaveIndicator state={states.readerGrayScale} />}
                        >
                            <Switch
                                id="reader-grayscale"
                                checked={settings.readerGrayScale}
                                onCheckedChange={(v) => set('readerGrayScale', v)}
                            />
                        </SettingsRow>
                        <SettingsRow
                            htmlFor="reader-invert"
                            label={t('dashboard:reader_invert')}
                            description={t('dashboard:reader_invert_description')}
                            status={<SaveIndicator state={states.readerInvert} />}
                        >
                            <Switch
                                id="reader-invert"
                                checked={settings.readerInvert}
                                onCheckedChange={(v) => set('readerInvert', v)}
                            />
                        </SettingsRow>
                    </div>
                </SettingsCard>

                {/* A stand-in page with the current filters, so changes are visible right away. */}
                <div
                    aria-hidden
                    className="flex aspect-2/3 items-center justify-center rounded-3xl border bg-background p-5 max-lg:hidden lg:sticky lg:top-24"
                    style={
                        settings.readerBgColor !== 'transparent'
                            ? { backgroundColor: settings.readerBgColor }
                            : undefined
                    }
                >
                    <div
                        className="flex size-full flex-col gap-2 rounded-md bg-white p-3 shadow-md"
                        style={{ filter }}
                    >
                        <div className="h-1/2 rounded-sm bg-linear-to-br from-rose-300 via-amber-200 to-sky-300" />
                        <div className="grid flex-1 grid-cols-2 gap-2">
                            <div className="rounded-sm border-2 border-neutral-800 bg-neutral-100" />
                            <div className="rounded-sm border-2 border-neutral-800 bg-neutral-300" />
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}

export function ReaderSettingsSection() {
    const { t } = useTranslation(['dashboard']);
    const { data, isLoading, error } = useApiQuery<UserSettings>(
        ['usersettings'],
        '/api/v1/usersettings'
    );

    return (
        <>
            <SettingsHeader title={t('dashboard:section_reader_settings')} />
            {isLoading ? (
                <LoadingState />
            ) : error || !data ? (
                <ErrorState error={error ?? 'Not found'} />
            ) : (
                <ReaderSettingsForm initial={{ ...DEFAULTS, ...data }} />
            )}
        </>
    );
}
