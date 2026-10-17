import path from 'path';
import { fileURLToPath } from 'url';
import { CONFIG_PATH } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** The root of the repository. */
export const rootPath = path.join(__dirname, '..', '..', '..', '..');
/** The source directory of the server package. */
export const serverPath = path.join(__dirname, '..');
/** The web client package, served by vite-express. */
export const webPath = path.join(rootPath, 'apps', 'web');
export const localesPath = path.join(rootPath, 'packages', 'shared', 'locales');
export const dbPath = path.join(CONFIG_PATH, 'data.sqlite');
export const logsPath = path.join(CONFIG_PATH, 'logs');
export const tempPath = path.join(CONFIG_PATH, 'temp');
export const coversPath = path.join(CONFIG_PATH, 'covers');
export const themesPath = path.join(CONFIG_PATH, 'themes');
export const themeSchemaPath = path.join(serverPath, 'services', 'themes', 'themeSchema.json');
export const builtinThemesPath = path.join(serverPath, 'services', 'themes', 'builtinThemes');
