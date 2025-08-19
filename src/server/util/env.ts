import { mkdirSync } from "fs";
import { config } from "dotenv";
config();

if (!process.env.DATA_PATH)
    throw new Error("DATA_PATH is not defined in environment variables");

if (!process.env.CONFIG_PATH)
    throw new Error("CONFIG_PATH is not defined in environment variables");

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

export const NODE_ENV = process.env.NODE_ENV || "development";
export const isProduction = NODE_ENV === "production";
export const PORT = envNumber("PORT", 52000);
export const DATA_PATH = process.env.DATA_PATH;
export const CONFIG_PATH = process.env.CONFIG_PATH;
export const JWT_SECRET = process.env.JWT_SECRET as string;
