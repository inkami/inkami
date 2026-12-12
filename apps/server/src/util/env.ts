import { mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';

/** The repository root. pnpm runs the server from apps/server, so relative paths are resolved from here. */
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

config({
    path: path.join(repoRoot, '.env'),
    quiet: true,
});

if (!process.env.CONFIG_PATH)
    throw new Error('CONFIG_PATH is not defined in environment variables');

if (!process.env.JWT_SECRET?.trim())
    throw new Error(
        'JWT_SECRET is not defined in environment variables. Set it to a long random string, e.g. generated with: openssl rand -hex 32'
    );

process.env.CONFIG_PATH = path.resolve(repoRoot, process.env.CONFIG_PATH);
mkdirSync(process.env.CONFIG_PATH, { recursive: true });

function envNumber(envVar: string, defaultValue: number): number {
    const value = process.env[envVar];
    if (value === undefined || value === null) {
        return defaultValue;
    }
    const parsed = Number(value);
    return isNaN(parsed) ? defaultValue : parsed;
}

export const NODE_ENV: string = process.env.NODE_ENV || 'development';
export const isProduction: boolean = NODE_ENV === 'production';
export const PORT: number = envNumber('PORT', 52000);
/** The path to the config files, db, user profile pictures, etc. */
export const CONFIG_PATH: string = process.env.CONFIG_PATH as string;
export const JWT_SECRET: string = process.env.JWT_SECRET as string;
export const SECURE_COOKIES: boolean = process.env.SECURE_COOKIES === 'true';
export const MEILISEARCH_HOST = process.env.MEILISEARCH_HOST as string | undefined;
export const MEILISEARCH_API_KEY = process.env.MEILISEARCH_API_KEY as string | undefined;
export const DISABLE_WELCOME_BANNER: boolean = process.env.DISABLE_WELCOME_BANNER === 'true';
export const DB_QUERY_LOGGING: boolean = process.env.DB_QUERY_LOGGING === 'true';
// Trust the X-Forwarded-* headers when behind a proxy (e.g. when using Docker with reverse proxy)
export const TRUST_PROXY: boolean | number | string = process.env.TRUST_PROXY
    ? process.env.TRUST_PROXY === 'true'
        ? true
        : process.env.TRUST_PROXY === 'false'
          ? false
          : isNaN(Number(process.env.TRUST_PROXY))
            ? process.env.TRUST_PROXY
            : Number(process.env.TRUST_PROXY)
    : false;
/** URL of an externally managed Go scanner. If set, no scanner process is spawned. */
export const SCANNER_URL = process.env.SCANNER_URL as string | undefined;
/** Path to the Go scanner binary that gets spawned when SCANNER_URL is not set. */
export const SCANNER_BINARY = process.env.SCANNER_BINARY as string | undefined;
/** Port the spawned Go scanner listens on (localhost only). */
export const SCANNER_PORT: number = envNumber('SCANNER_PORT', 4321);
/** Forces the built-in TypeScript scanner even when the Go scanner is available. */
export const DISABLE_GO_SCANNER: boolean = process.env.DISABLE_GO_SCANNER === 'true';
