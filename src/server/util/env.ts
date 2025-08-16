import { config } from "dotenv";
config();

if (!process.env.DATA_PATH) {
    throw new Error("DATA_PATH is not defined in environment variables");
}

function envNumber(
    envVar: string,
    defaultValue: number | null = null
): number | null {
    const value = process.env[envVar];
    if (value === undefined || value === null) {
        return defaultValue;
    }
    const parsed = Number(value);
    return isNaN(parsed) ? defaultValue : parsed;
}

export const NODE_ENV = process.env.NODE_ENV || "development";
export const isProduction = NODE_ENV === "production";
export const PORT = envNumber("PORT", 3000);
export const DATA_PATH = process.env.DATA_PATH;
