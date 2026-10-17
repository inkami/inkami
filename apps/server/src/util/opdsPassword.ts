import crypto from 'crypto';

/**
 * Generates a random password for OPDS authentication.
 * @returns A random hexadecimal string.
 */
export function generateOpdsPassword(): string {
    return crypto.randomBytes(8).toString('hex');
}
