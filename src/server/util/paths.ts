import path from 'path';
import { fileURLToPath } from 'url';
import { CONFIG_PATH, DATA_PATH } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const rootPath = path.join(__dirname, '..', '..', '..');
export const srcPath = path.join(rootPath, 'src');
export const serverPath = path.join(srcPath, 'server');
export const localesPath = path.join(srcPath, 'i18n', 'resources');
export const publicPath = path.join(rootPath, 'public');
export const dataPath = DATA_PATH || path.join(rootPath, 'data');
export const dbPath = path.join(CONFIG_PATH, 'data.sqlite');
export const logsPath = path.join(CONFIG_PATH, 'logs');
export const tempPath = path.join(CONFIG_PATH, 'temp');
export const coversPath = path.join(CONFIG_PATH, 'covers');
export const themesPath = path.join(CONFIG_PATH, 'themes');
export const themeSchemaPath = path.join(serverPath, 'services', 'themes', 'themeSchema.json');
export const builtinThemesPath = path.join(serverPath, 'services', 'themes', 'builtinThemes');
