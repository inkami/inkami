import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Shield,
    ShieldCheck,
    Key,
    AlertTriangle,
    Copy,
    Download,
    ChevronRight,
    CheckCircle,
} from 'lucide-react';
import OtpInput from 'react-otp-input';
import { apiFetch } from '../../../../auth/apiFetch.js';
import Modal from '../../../common/Modal.js';
import { QRCodeSVG } from 'qrcode.react';

interface TOTPStatus {
    enabled: boolean;
    backupCodesCount: number;
}

interface TOTPSetupData {
    secret: string;
    qrCodeUrl: string;
    backupCodes: string[];
}

const fetchTOTPStatus = async (): Promise<TOTPStatus> => {
    return apiFetch<TOTPStatus>('/api/v1/users/me/totp/status');
};

const setupTOTP = async (): Promise<TOTPSetupData> => {
    return apiFetch<TOTPSetupData>('/api/v1/users/me/totp/setup', {
        method: 'POST',
    });
};

const enableTOTP = async (data: { secret: string; token: string; backupCodes: string[] }) => {
    return apiFetch('/api/v1/users/me/totp/enable', {
        method: 'POST',
        body: JSON.stringify(data),
    });
};

const disableTOTP = async (data: { password: string; token?: string; backupCode?: string }) => {
    return apiFetch('/api/v1/users/me/totp/disable', {
        method: 'POST',
        body: JSON.stringify(data),
    });
};

const regenerateBackupCodes = async (data: { password: string; token: string }) => {
    return apiFetch<{ backupCodes: string[] }>('/api/v1/users/me/totp/backup-codes', {
        method: 'POST',
        body: JSON.stringify(data),
    });
};

export default function TOTPSection() {
    const queryClient = useQueryClient();

    const [showSetupModal, setShowSetupModal] = useState(false);
    const [setupStep, setSetupStep] = useState<'scan' | 'verify' | 'backup'>('scan');
    const [showDisableModal, setShowDisableModal] = useState(false);
    const [showBackupCodesModal, setShowBackupCodesModal] = useState(false);
    const [setupData, setSetupData] = useState<TOTPSetupData | null>(null);
    const [setupToken, setSetupToken] = useState('');
    const [disablePassword, setDisablePassword] = useState('');
    const [disableToken, setDisableToken] = useState('');
    const [disableBackupCode, setDisableBackupCode] = useState('');
    const [backupCodesPassword, setBackupCodesPassword] = useState('');
    const [backupCodesToken, setBackupCodesToken] = useState('');
    const [newBackupCodes, setNewBackupCodes] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);

    const resetDisableModal = () => {
        setShowDisableModal(false);
        setDisablePassword('');
        setDisableToken('');
        setDisableBackupCode('');
        setError(null);
    };

    const resetBackupCodesModal = () => {
        setShowBackupCodesModal(false);
        setBackupCodesPassword('');
        setBackupCodesToken('');
        setError(null);
    };

    const resetSetupModal = () => {
        setShowSetupModal(false);
        setSetupData(null);
        setSetupToken('');
        setSetupStep('scan');
        setError(null);
    };

    const { data: totpStatus, isLoading } = useQuery({
        queryKey: ['totp-status'],
        queryFn: fetchTOTPStatus,
    });

    const setupMutation = useMutation({
        mutationFn: setupTOTP,
        onSuccess: (data) => {
            setSetupData(data);
            setShowSetupModal(true);
            setError(null);
        },
        onError: (err: any) => {
            setError(err.message || 'Failed to setup TOTP');
        },
    });

    const enableMutation = useMutation({
        mutationFn: enableTOTP,
        onSuccess: () => {
            setSetupStep('backup');
            setError(null);
            queryClient.invalidateQueries({ queryKey: ['totp-status'] });
        },
        onError: (err: any) => {
            setError(err.message || 'Failed to enable TOTP');
            setSetupToken('');
        },
    });

    const disableMutation = useMutation({
        mutationFn: disableTOTP,
        onSuccess: () => {
            setShowDisableModal(false);
            setDisablePassword('');
            setDisableToken('');
            setDisableBackupCode('');
            setError(null);
            queryClient.invalidateQueries({ queryKey: ['totp-status'] });
        },
        onError: (err: any) => {
            setError(err.message || 'Failed to disable TOTP');
        },
    });

    const backupCodesMutation = useMutation({
        mutationFn: regenerateBackupCodes,
        onSuccess: (data) => {
            setNewBackupCodes(data.backupCodes);
            setShowBackupCodesModal(false);
            setBackupCodesPassword('');
            setBackupCodesToken('');
            setError(null);
            queryClient.invalidateQueries({ queryKey: ['totp-status'] });
        },
        onError: (err: any) => {
            setError(err.message || 'Failed to regenerate backup codes');
        },
    });

    const handleSetupTOTP = () => {
        setError(null);
        setSetupStep('scan');
        setupMutation.mutate();
    };

    const handleEnableTOTP = (setupTokenOverride?: string) => {
        if (!setupData || !setupToken) return;

        enableMutation.mutate({
            secret: setupData.secret,
            token: setupTokenOverride || setupToken,
            backupCodes: setupData.backupCodes,
        });
    };

    const handleFinishSetup = () => {
        setShowSetupModal(false);
        setSetupData(null);
        setSetupToken('');
        setSetupStep('scan');
        setError(null);
    };

    const handleDisableTOTP = () => {
        if (!disablePassword) return;

        const data: any = { password: disablePassword };
        if (disableToken) data.token = disableToken;
        if (disableBackupCode) data.backupCode = disableBackupCode;

        disableMutation.mutate(data);
    };

    const handleRegenerateBackupCodes = () => {
        if (!backupCodesPassword || !backupCodesToken) return;

        backupCodesMutation.mutate({
            password: backupCodesPassword,
            token: backupCodesToken,
        });
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
    };

    const downloadBackupCodes = (codes: string[]) => {
        const content = codes.join('\n');
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'inkami-backup-codes.txt';
        a.click();
        URL.revokeObjectURL(url);
    };

    if (isLoading) {
        return <div className="animate-pulse bg-muted h-20 rounded-lg"></div>;
    }

    return (
        <div className="card p-6 bg-secondary/70 flex flex-col gap-3">
            <div className="flex items-center gap-3">
                {totpStatus?.enabled ? (
                    <ShieldCheck className="h-6 w-6 text-green-500" />
                ) : (
                    <Shield className="h-6 w-6 text-muted-foreground" />
                )}
                <h3 className="text-lg font-semibold">Two-Factor Authentication</h3>
            </div>

            {error && (
                <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-lg">
                    {error}
                </div>
            )}

            <div className="flex flex-col gap-5">
                <p className="text-muted-foreground">
                    {totpStatus?.enabled
                        ? 'TOTP is currently enabled for your account. Use your authenticator app to generate codes.'
                        : 'Secure your account with two-factor authentication using an authenticator app.'}
                </p>

                {totpStatus?.enabled ? (
                    <>
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">
                                Backup codes remaining: {totpStatus.backupCodesCount}
                            </span>
                        </div>

                        <div className="flex flex-col md:flex-row gap-3 w-full">
                            <button
                                className="btn-secondary grow"
                                onClick={() => setShowBackupCodesModal(true)}
                            >
                                <Key />
                                Regenerate Backup Codes
                            </button>
                            <button
                                className="btn-destructive"
                                onClick={() => setShowDisableModal(true)}
                            >
                                <AlertTriangle />
                                Disable TOTP
                            </button>
                        </div>
                    </>
                ) : (
                    <button
                        type="button"
                        className="btn"
                        onClick={handleSetupTOTP}
                        disabled={setupMutation.isPending}
                    >
                        {setupMutation.isPending ? 'Setting up...' : 'Enable TOTP'}
                    </button>
                )}
            </div>

            {/* Setup Modal */}
            <Modal isOpen={showSetupModal} onClose={resetSetupModal}>
                {setupData && (
                    <div className="space-y-6">
                        {setupStep === 'scan' && (
                            <div>
                                <h4 className="flex items-center gap-2 text-lg mb-2">
                                    <span className="font-bold">Setup 2fa</span>
                                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-muted-foreground font-semibold">
                                        Scan QR Code
                                    </span>
                                </h4>
                                <p className="text-muted-foreground mb-4">
                                    Scan this QR code with your authenticator app (Google
                                    Authenticator, Authy, etc.)
                                </p>

                                <div className="flex flex-col items-center">
                                    <div className="flex flex-col items-center mb-4 w-fit">
                                        <div className="flex justify-center bg-white p-2 rounded-md w-fit">
                                            <QRCodeSVG value={setupData.qrCodeUrl} size={200} />
                                        </div>
                                        <button
                                            className="btn-ghost mt-2 text-muted-foreground"
                                            onClick={() => copyToClipboard(setupData.qrCodeUrl)}
                                        >
                                            <Copy />
                                            Copy URL
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <button className="btn-secondary" onClick={resetSetupModal}>
                                        Cancel
                                    </button>
                                    <button
                                        className="btn"
                                        onClick={() => {
                                            setSetupStep('verify');
                                            setError(null);
                                        }}
                                    >
                                        I have scanned the QR code
                                    </button>
                                </div>
                            </div>
                        )}

                        {setupStep === 'verify' && (
                            <div className="flex flex-col items-center gap-2">
                                <h4 className="flex items-center gap-2 text-lg w-full">
                                    <span className="font-bold">Setup 2fa</span>
                                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-muted-foreground font-semibold">
                                        Enter Verification Code
                                    </span>
                                </h4>
                                <p className="text-muted-foreground w-full">
                                    Enter the 6-digit code from your authenticator app
                                </p>
                                <div className="flex justify-center my-4">
                                    <OtpInput
                                        value={setupToken}
                                        onChange={(value) => {
                                            setSetupToken(value);
                                            if (value.length === 6) {
                                                // Auto-submit when 6 digits are entered
                                                setTimeout(() => handleEnableTOTP(value), 100);
                                            }
                                        }}
                                        numInputs={6}
                                        renderInput={(props) => (
                                            <input
                                                {...props}
                                                className="min-w-8 md:min-w-12 w-8 md:w-12 min-h-12 md:min-h-16 mx-1 md:mx-2 text-xl md:text-2xl font-bold text-center border border-border rounded-md focus:border-primary focus:outline-none bg-background text-foreground [caret-color:transparent]"
                                            />
                                        )}
                                    />
                                </div>
                                {enableMutation.isPending && (
                                    <p className="text-muted-foreground">Verifying your code...</p>
                                )}

                                <button
                                    className="btn-secondary"
                                    onClick={() => setSetupStep('scan')}
                                    disabled={enableMutation.isPending}
                                >
                                    Back to QR Code
                                </button>
                            </div>
                        )}

                        {setupStep === 'backup' && (
                            <div className="text-center">
                                <div className="mb-3">
                                    <ShieldCheck className="h-12 w-12 text-green-500 mx-auto mb-3" />
                                    <h4 className="text-lg font-bold mb-2">
                                        TOTP Enabled Successfully!
                                    </h4>
                                </div>

                                <p className="text-muted-foreground mb-5">
                                    Save these backup codes in a safe place. You can use them to
                                    access your account if you lose your device.
                                </p>

                                <div className="grid grid-cols-2 gap-2 font-mono text-sm mb-4">
                                    {setupData.backupCodes.map((code, index) => (
                                        <div key={index} className="text-center">
                                            {code}
                                        </div>
                                    ))}
                                </div>

                                <button
                                    className="btn-secondary mt-2 w-full mb-4"
                                    onClick={() => downloadBackupCodes(setupData.backupCodes)}
                                >
                                    <Download />
                                    Download Backup Codes
                                </button>

                                <button className="btn w-full" onClick={handleFinishSetup}>
                                    <CheckCircle />I have Saved My Backup Codes
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Disable Modal */}
            <Modal isOpen={showDisableModal} onClose={resetDisableModal}>
                <div>
                    <h4 className="text-lg font-bold mb-4">Disable TOTP</h4>
                    <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-lg mb-4">
                        <AlertTriangle className="h-4 w-4 inline mr-2" />
                        Warning: Disabling TOTP will make your account less secure.
                    </div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium mb-2">Current Password *</label>
                        <input
                            type="password"
                            className="input w-full"
                            value={disablePassword}
                            onChange={(e) => setDisablePassword(e.target.value)}
                            required
                        />
                    </div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium mb-2">
                            TOTP Code (or use backup code below)
                        </label>
                        <div className="flex justify-center">
                            <OtpInput
                                value={disableToken}
                                onChange={setDisableToken}
                                numInputs={6}
                                renderInput={(props) => (
                                    <input
                                        {...props}
                                        className="min-w-8 w-8 min-h-12 mx-1 text-xl font-bold text-center border border-border rounded-md focus:border-primary focus:outline-none bg-background text-foreground [caret-color:transparent]"
                                    />
                                )}
                            />
                        </div>
                    </div>

                    <div className="text-center text-muted-foreground mb-2">OR</div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium mb-2">Backup Code</label>
                        <input
                            type="text"
                            className="input w-full"
                            value={disableBackupCode}
                            onChange={(e) => setDisableBackupCode(e.target.value)}
                            placeholder="XXXX-XXXX"
                        />
                    </div>

                    <div className="flex justify-end gap-3">
                        <button className="btn-secondary" onClick={resetDisableModal}>
                            Cancel
                        </button>
                        <button
                            className="btn-destructive"
                            onClick={handleDisableTOTP}
                            disabled={
                                !disablePassword ||
                                (!disableToken && !disableBackupCode) ||
                                disableMutation.isPending
                            }
                        >
                            {disableMutation.isPending ? 'Disabling...' : 'Disable TOTP'}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Backup Codes Modal */}
            <Modal isOpen={showBackupCodesModal} onClose={resetBackupCodesModal}>
                <div>
                    <h4 className="text-lg font-bold mb-1.5">Regenerate Backup Codes</h4>

                    <p className="text-muted-foreground mb-4">
                        This will generate new backup codes and invalidate your existing ones.
                    </p>

                    <div className="mb-4">
                        <label className="block text-sm font-medium mb-2">Current Password *</label>
                        <input
                            type="password"
                            className="input w-full"
                            value={backupCodesPassword}
                            onChange={(e) => setBackupCodesPassword(e.target.value)}
                            required
                        />
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-medium mb-2">TOTP Code *</label>
                        <div className="flex justify-center">
                            <OtpInput
                                value={backupCodesToken}
                                onChange={setBackupCodesToken}
                                numInputs={6}
                                renderInput={(props) => (
                                    <input
                                        {...props}
                                        className="min-w-8 w-8 min-h-12 mx-1 text-xl font-bold text-center border border-border rounded-md focus:border-primary focus:outline-none bg-background text-foreground [caret-color:transparent]"
                                    />
                                )}
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-3">
                        <button className="btn-secondary" onClick={resetBackupCodesModal}>
                            Cancel
                        </button>
                        <button
                            className="btn"
                            onClick={handleRegenerateBackupCodes}
                            disabled={
                                !backupCodesPassword ||
                                backupCodesToken.length !== 6 ||
                                backupCodesMutation.isPending
                            }
                        >
                            {backupCodesMutation.isPending ? 'Generating...' : 'Generate New Codes'}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* New Backup Codes Display */}
            <Modal isOpen={newBackupCodes.length > 0} onClose={() => setNewBackupCodes([])}>
                <div>
                    <h4 className="text-lg font-bold mb-1.5">New Backup Codes</h4>
                    <p className="text-muted-foreground mb-6">
                        Your new backup codes have been generated. Save them in a safe place.
                    </p>

                    <div className="grid grid-cols-2 gap-2 font-mono text-sm mb-4">
                        {newBackupCodes.map((code, index) => (
                            <div key={index} className="text-center">
                                {code}
                            </div>
                        ))}
                    </div>

                    <button
                        className="btn-secondary mt-2 w-full mb-4"
                        onClick={() => downloadBackupCodes(newBackupCodes)}
                    >
                        <Download />
                        Download Backup Codes
                    </button>

                    <button className="btn w-full" onClick={() => setNewBackupCodes([])}>
                        <CheckCircle />I have Saved My Backup Codes
                    </button>
                </div>
            </Modal>
        </div>
    );
}
