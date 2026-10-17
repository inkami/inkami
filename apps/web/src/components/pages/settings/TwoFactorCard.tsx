import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import {
    CircleAlert,
    CircleCheck,
    Copy,
    Download,
    KeyRound,
    Shield,
    ShieldCheck,
    ShieldOff,
    TriangleAlert,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { OTPField, OTPFieldInput } from '@/components/ui/otp-field';
import { Skeleton } from '@/components/ui/skeleton';
import { toastManager } from '@/components/ui/toast';
import { SettingsCard } from './SettingsCard';

const OTP_LENGTH = 6;
const STATUS_KEY = ['totp-status'];

interface TOTPStatus {
    enabled: boolean;
    backupCodesCount: number;
}

interface TOTPSetupData {
    secret: string;
    qrCodeUrl: string;
    backupCodes: string[];
}

function Otp({
    value,
    onChange,
    onComplete,
    label,
    autoFocus,
}: {
    value: string;
    onChange: (value: string) => void;
    onComplete?: (value: string) => void;
    label: string;
    autoFocus?: boolean;
}) {
    return (
        <OTPField
            length={OTP_LENGTH}
            value={value}
            onValueChange={onChange}
            onValueComplete={onComplete}
            size="lg"
            className="justify-center"
            autoFocus={autoFocus}
        >
            {Array.from({ length: OTP_LENGTH }, (_, i) => (
                <OTPFieldInput key={i} aria-label={`${label} ${i + 1}`} />
            ))}
        </OTPField>
    );
}

function ErrorAlert({ error }: { error: string | null }) {
    if (!error) return null;
    return (
        <Alert variant="error">
            <CircleAlert />
            <AlertDescription>{error}</AlertDescription>
        </Alert>
    );
}

function downloadCodes(codes: string[]) {
    const url = URL.createObjectURL(new Blob([codes.join('\n')], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'inkami-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
}

/** The backup codes in a grid, with a download button. */
function BackupCodes({ codes }: { codes: string[] }) {
    const { t } = useTranslation(['dashboard']);
    return (
        <div className="flex flex-col gap-3">
            <ul className="grid grid-cols-2 gap-2 rounded-2xl border bg-muted/40 p-4 font-mono text-sm">
                {codes.map((code) => (
                    <li key={code} className="text-center tracking-wider">
                        {code}
                    </li>
                ))}
            </ul>
            <Button variant="outline" className="rounded-full" onClick={() => downloadCodes(codes)}>
                <Download />
                {t('dashboard:download_backup_codes')}
            </Button>
        </div>
    );
}

function SetupDialog({ setup, onClose }: { setup: TOTPSetupData | null; onClose: () => void }) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [step, setStep] = useState<'scan' | 'verify' | 'backup'>('scan');
    const [code, setCode] = useState('');
    const [error, setError] = useState<string | null>(null);

    const enable = useMutation({
        mutationFn: (token: string) =>
            api.post('/api/v1/users/me/totp/enable', {
                secret: setup!.secret,
                token,
                backupCodes: setup!.backupCodes,
            }),
        onSuccess: () => {
            setStep('backup');
            setError(null);
            void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
        },
        onError: (err: Error) => {
            setError(err.message);
            setCode('');
        },
    });

    const close = () => {
        setStep('scan');
        setCode('');
        setError(null);
        onClose();
    };

    const crumb = (current: string) => (
        <DialogTitle className="flex items-center gap-2">
            {t('dashboard:setup_2fa')}
            <span className="text-muted-foreground">/</span>
            <span className="text-muted-foreground">{current}</span>
        </DialogTitle>
    );

    return (
        <Dialog
            open={!!setup}
            // The backup step must be finished with its own button, so the codes are not lost.
            onOpenChange={(open) => !open && step !== 'backup' && close()}
        >
            <DialogPopup className="sm:max-w-md" showCloseButton={step !== 'backup'}>
                {setup && step === 'scan' && (
                    <>
                        <DialogHeader>
                            {crumb(t('dashboard:scan_qr_code'))}
                            <DialogDescription>
                                {t('dashboard:scan_qr_code_description')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogPanel className="flex flex-col items-center gap-2">
                            <div className="rounded-2xl bg-white p-3">
                                <QRCodeSVG value={setup.qrCodeUrl} size={192} />
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="rounded-full text-muted-foreground"
                                onClick={() => {
                                    void navigator.clipboard.writeText(setup.qrCodeUrl);
                                    toastManager.add({
                                        type: 'success',
                                        title: t('common:copied'),
                                    });
                                }}
                            >
                                <Copy />
                                {t('dashboard:copy_url')}
                            </Button>
                        </DialogPanel>
                        <DialogFooter>
                            <DialogClose render={<Button variant="ghost" />}>
                                {t('common:cancel')}
                            </DialogClose>
                            <Button onClick={() => setStep('verify')}>
                                {t('dashboard:i_have_scanned_the_qr_code')}
                            </Button>
                        </DialogFooter>
                    </>
                )}

                {setup && step === 'verify' && (
                    <>
                        <DialogHeader>
                            {crumb(t('dashboard:enter_verification_code'))}
                            <DialogDescription>
                                {t('dashboard:enter_verification_code_description')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogPanel className="flex flex-col gap-4">
                            <ErrorAlert error={error} />
                            <Otp
                                value={code}
                                onChange={setCode}
                                onComplete={(value) => enable.mutate(value)}
                                label={t('dashboard:totp_code')}
                                autoFocus
                            />
                            {enable.isPending && (
                                <p className="text-center text-muted-foreground text-sm">
                                    {t('dashboard:verifying_code')}
                                </p>
                            )}
                        </DialogPanel>
                        <DialogFooter>
                            <Button
                                variant="ghost"
                                onClick={() => setStep('scan')}
                                disabled={enable.isPending}
                            >
                                {t('dashboard:back_to_qr_code')}
                            </Button>
                        </DialogFooter>
                    </>
                )}

                {setup && step === 'backup' && (
                    <>
                        <DialogHeader className="items-center text-center">
                            <ShieldCheck className="size-10 text-success" />
                            <DialogTitle>{t('dashboard:2fa_enabled_success')}</DialogTitle>
                            <DialogDescription>
                                {t('dashboard:save_backup_codes_desc')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogPanel>
                            <BackupCodes codes={setup.backupCodes} />
                        </DialogPanel>
                        <DialogFooter>
                            <Button className="w-full" onClick={close}>
                                <CircleCheck />
                                {t('dashboard:i_have_saved_my_backup_codes')}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogPopup>
        </Dialog>
    );
}

function DisableDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [password, setPassword] = useState('');
    const [token, setToken] = useState('');
    const [backupCode, setBackupCode] = useState('');
    const [error, setError] = useState<string | null>(null);

    const reset = () => {
        setPassword('');
        setToken('');
        setBackupCode('');
        setError(null);
    };

    const disable = useMutation({
        mutationFn: () =>
            api.post('/api/v1/users/me/totp/disable', {
                password,
                ...(token ? { token } : {}),
                ...(backupCode ? { backupCode } : {}),
            }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
            reset();
            onOpenChange(false);
        },
        onError: (err: Error) => setError(err.message),
    });

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) reset();
                onOpenChange(next);
            }}
        >
            <DialogPopup className="sm:max-w-md">
                <Form
                    className="contents"
                    onSubmit={(e) => {
                        e.preventDefault();
                        disable.mutate();
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{t('dashboard:disable_2fa')}</DialogTitle>
                    </DialogHeader>
                    <DialogPanel className="flex flex-col gap-4">
                        <Alert variant="warning">
                            <TriangleAlert />
                            <AlertDescription>
                                {t('dashboard:waning_disabling_2fa')}
                            </AlertDescription>
                        </Alert>
                        <ErrorAlert error={error} />
                        <Field>
                            <FieldLabel>{t('dashboard:current_password')}</FieldLabel>
                            <Input
                                type="password"
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </Field>
                        <Field className="items-center">
                            <FieldLabel>{t('dashboard:totp_code')}</FieldLabel>
                            <Otp
                                value={token}
                                onChange={setToken}
                                label={t('dashboard:totp_code')}
                            />
                        </Field>
                        <div className="flex items-center gap-3 text-muted-foreground text-xs">
                            <span className="h-px flex-1 bg-border" />
                            {t('common:or')}
                            <span className="h-px flex-1 bg-border" />
                        </div>
                        <Field>
                            <FieldLabel>{t('dashboard:backup_code')}</FieldLabel>
                            <Input
                                value={backupCode}
                                onChange={(e) => setBackupCode(e.target.value)}
                                placeholder="XXXX-XXXX"
                                className="text-center tracking-widest"
                            />
                        </Field>
                    </DialogPanel>
                    <DialogFooter>
                        <DialogClose render={<Button variant="ghost" />}>
                            {t('common:cancel')}
                        </DialogClose>
                        <Button
                            type="submit"
                            variant="destructive"
                            loading={disable.isPending}
                            disabled={!password || (token.length < OTP_LENGTH && !backupCode)}
                        >
                            {t('dashboard:disable_2fa')}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogPopup>
        </Dialog>
    );
}

function RegenerateDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [password, setPassword] = useState('');
    const [token, setToken] = useState('');
    const [codes, setCodes] = useState<string[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const reset = () => {
        setPassword('');
        setToken('');
        setCodes(null);
        setError(null);
    };

    const regenerate = useMutation({
        mutationFn: () =>
            api.post<{ backupCodes: string[] }>('/api/v1/users/me/totp/backup-codes', {
                password,
                token,
            }),
        onSuccess: (data) => {
            setCodes(data.backupCodes);
            setError(null);
            void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
        },
        onError: (err: Error) => setError(err.message),
    });

    const close = () => {
        reset();
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && !codes && close()}>
            <DialogPopup className="sm:max-w-md" showCloseButton={!codes}>
                {codes ? (
                    <>
                        <DialogHeader>
                            <DialogTitle>{t('dashboard:new_backup_codes')}</DialogTitle>
                            <DialogDescription>
                                {t('dashboard:new_backup_codes_desc')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogPanel>
                            <BackupCodes codes={codes} />
                        </DialogPanel>
                        <DialogFooter>
                            <Button className="w-full" onClick={close}>
                                <CircleCheck />
                                {t('dashboard:i_have_saved_my_new_backup_codes')}
                            </Button>
                        </DialogFooter>
                    </>
                ) : (
                    <Form
                        className="contents"
                        onSubmit={(e) => {
                            e.preventDefault();
                            regenerate.mutate();
                        }}
                    >
                        <DialogHeader>
                            <DialogTitle>{t('dashboard:regenerate_backup_codes')}</DialogTitle>
                            <DialogDescription>
                                {t('dashboard:regenerate_backup_codes_desc')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogPanel className="flex flex-col gap-4">
                            <ErrorAlert error={error} />
                            <Field>
                                <FieldLabel>{t('dashboard:current_password')}</FieldLabel>
                                <Input
                                    type="password"
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                />
                            </Field>
                            <Field className="items-center">
                                <FieldLabel>{t('dashboard:totp_code')}</FieldLabel>
                                <Otp
                                    value={token}
                                    onChange={setToken}
                                    label={t('dashboard:totp_code')}
                                />
                            </Field>
                        </DialogPanel>
                        <DialogFooter>
                            <DialogClose render={<Button variant="ghost" />}>
                                {t('common:cancel')}
                            </DialogClose>
                            <Button
                                type="submit"
                                loading={regenerate.isPending}
                                disabled={!password || token.length !== OTP_LENGTH}
                            >
                                {t('dashboard:generate_new_backup_codes')}
                            </Button>
                        </DialogFooter>
                    </Form>
                )}
            </DialogPopup>
        </Dialog>
    );
}

export function TwoFactorCard() {
    const { t } = useTranslation(['dashboard']);
    const { data: status, isLoading } = useApiQuery<TOTPStatus>(
        STATUS_KEY,
        '/api/v1/users/me/totp/status'
    );
    const [setup, setSetup] = useState<TOTPSetupData | null>(null);
    const [disableOpen, setDisableOpen] = useState(false);
    const [regenerateOpen, setRegenerateOpen] = useState(false);

    const startSetup = useMutation({
        mutationFn: () => api.post<TOTPSetupData>('/api/v1/users/me/totp/setup'),
        onSuccess: setSetup,
        onError: (err: Error) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const enabled = status?.enabled ?? false;

    return (
        <SettingsCard
            title={t('dashboard:2fa')}
            icon={enabled ? <ShieldCheck className="text-success!" /> : <Shield />}
            description={
                isLoading
                    ? undefined
                    : t(enabled ? 'dashboard:2fa_enabled' : 'dashboard:2fa_disabled')
            }
        >
            {isLoading ? (
                <Skeleton className="h-9 w-full rounded-full" />
            ) : enabled ? (
                <div className="flex flex-col gap-3">
                    <p className="text-muted-foreground text-sm">
                        {t('dashboard:2fa_backup_codes_remaining', {
                            count: status?.backupCodesCount,
                        })}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            variant="outline"
                            className="flex-1 rounded-full"
                            onClick={() => setRegenerateOpen(true)}
                        >
                            <KeyRound />
                            {t('dashboard:regenerate_backup_codes')}
                        </Button>
                        <Button
                            variant="destructive-outline"
                            className="rounded-full"
                            onClick={() => setDisableOpen(true)}
                        >
                            <ShieldOff />
                            {t('dashboard:disable_2fa')}
                        </Button>
                    </div>
                </div>
            ) : (
                <Button
                    className="self-start rounded-full"
                    loading={startSetup.isPending}
                    onClick={() => startSetup.mutate()}
                >
                    <ShieldCheck />
                    {t('dashboard:enable_2fa')}
                </Button>
            )}

            <SetupDialog setup={setup} onClose={() => setSetup(null)} />
            <DisableDialog open={disableOpen} onOpenChange={setDisableOpen} />
            <RegenerateDialog open={regenerateOpen} onOpenChange={setRegenerateOpen} />
        </SettingsCard>
    );
}
