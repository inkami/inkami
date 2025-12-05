import { mkdirSync } from 'fs';
import { config } from 'dotenv';
config({
    quiet: true,
});

if (!process.env.DATA_PATH) throw new Error('DATA_PATH is not defined in environment variables');

if (!process.env.CONFIG_PATH)
    throw new Error('CONFIG_PATH is not defined in environment variables');

mkdirSync(process.env.DATA_PATH, { recursive: true });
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
/** The path to the library. */
export const DATA_PATH: string = process.env.DATA_PATH as string;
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
