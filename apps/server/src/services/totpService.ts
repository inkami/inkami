import { createGuardrails, generateSecret, generateURI, verifySync } from 'otplib';
import crypto from 'crypto';
import { fetchServerSettings } from './settings.js';

const TOTP_OPTIONS = {
    epochTolerance: 30, // Allow 1 step before/after for clock drift
    period: 30, // 30-second time window
    digits: 6,
} as const;

// Secrets created with otplib v12 are 10 bytes, below the v13 default minimum of 16
const legacySecretGuardrails = createGuardrails({ MIN_SECRET_BYTES: 10 });

export interface TOTPSetupResult {
    secret: string;
    qrCodeUrl: string;
    backupCodes: string[];
}

/**
 * Generate a new TOTP secret and QR code for user setup
 */
export async function generateTOTPSetup(username: string): Promise<TOTPSetupResult> {
    const secret = generateSecret();

    const serviceName = (await fetchServerSettings()).serverName;
    const qrCodeUrl = generateURI({ issuer: serviceName, label: username, secret });

    const backupCodes = generateBackupCodes();

    return {
        secret,
        qrCodeUrl,
        backupCodes,
    };
}

/**
 * Verify a TOTP token
 */
export function verifyTOTPToken(token: string, secret: string): boolean {
    try {
        return verifySync({ token, secret, ...TOTP_OPTIONS, guardrails: legacySecretGuardrails })
            .valid;
    } catch {
        return false;
    }
}

/**
 * Generate backup codes for account recovery
 */
export function generateBackupCodes(count: number = 10): string[] {
    const codes: string[] = [];

    for (let i = 0; i < count; i++) {
        const code = crypto.randomBytes(4).toString('hex').toUpperCase();
        codes.push(`${code.slice(0, 4)}-${code.slice(4)}`);
    }

    return codes;
}

/**
 * Verify a backup code
 */
export function verifyBackupCode(inputCode: string, backupCodes: string[]): boolean {
    const normalizedInput = inputCode.replace(/[-\s]/g, '').toUpperCase();

    return backupCodes.some((code) => {
        const normalizedCode = code.replace(/[-\s]/g, '').toUpperCase();
        return normalizedCode === normalizedInput;
    });
}

/**
 * Remove a used backup code from the list
 */
export function removeBackupCode(usedCode: string, backupCodes: string[]): string[] {
    const normalizedUsed = usedCode.replace(/[-\s]/g, '').toUpperCase();

    return backupCodes.filter((code) => {
        const normalizedCode = code.replace(/[-\s]/g, '').toUpperCase();
        return normalizedCode !== normalizedUsed;
    });
}

/**
 * Hash backup codes for secure storage
 */
export function hashBackupCodes(codes: string[]): string[] {
    return codes.map((code) => {
        const normalized = code.replace(/[-\s]/g, '').toUpperCase();
        return crypto.createHash('sha256').update(normalized).digest('hex');
    });
}

/**
 * Verify a backup code against hashed codes
 */
export function verifyHashedBackupCode(inputCode: string, hashedCodes: string[]): boolean {
    const normalized = inputCode.replace(/[-\s]/g, '').toUpperCase();
    const inputHash = crypto.createHash('sha256').update(normalized).digest('hex');

    return hashedCodes.includes(inputHash);
}

/**
 * Remove a used backup code from hashed list
 */
export function removeHashedBackupCode(usedCode: string, hashedCodes: string[]): string[] {
    const normalized = usedCode.replace(/[-\s]/g, '').toUpperCase();
    const usedHash = crypto.createHash('sha256').update(normalized).digest('hex');

    return hashedCodes.filter((hash) => hash !== usedHash);
}
