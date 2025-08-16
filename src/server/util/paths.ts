import path from "path";
import { fileURLToPath } from "url";
import { CONFIG_PATH, DATA_PATH } from "./env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const rootPath = path.join(__dirname, "..", "..", "..");
export const srcPath = path.join(rootPath, "src");
export const serverPath = path.join(srcPath, "server");
export const dataPath = DATA_PATH || path.join(rootPath, "data");
export const dbPath = path.join(CONFIG_PATH, "data.sqlite");
export const logsPath = path.join(CONFIG_PATH, "logs");
