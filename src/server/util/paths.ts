import path from "path";
import { fileURLToPath } from "url";
import { config } from "dotenv";
config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const rootPath = path.join(__dirname, "..", "..", "..");
export const srcPath = path.join(rootPath, "src");
export const serverPath = path.join(srcPath, "server");
export const dataPath = process.env.DATA_PATH || path.join(rootPath, "data");
