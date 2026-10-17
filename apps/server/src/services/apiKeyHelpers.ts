import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/**
 * Generates a new API key.
 * @param bytes The number of random bytes to generate.
 * @param prefix The prefix to use for the API key.
 * @returns The generated API key.
 */
export function generateApiKey(bytes = 32, prefix = 'ik_'): string {
    const token = randomBytes(bytes).toString('base64url');
    return `${prefix}${token}`;
}

/**
 * Hashes an API key using SHA-256.
 * @param key The API key to hash.
 * @returns The hashed API key.
 */
export function hashApiKey(key: string): string {
    return createHash('sha256').update(key).digest('hex');
}

/**
 * Compares two hexadecimal strings in constant time.
 * @param aHex The first hex string.
 * @param bHex The second hex string.
 * @returns True if the hex strings are equal, false otherwise.
 */
export function constantTimeEqualHex(aHex: string, bHex: string): boolean {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
}
