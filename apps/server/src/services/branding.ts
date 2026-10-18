import fs from 'fs/promises';
import { customLogoPath } from '../util/paths.js';

export async function getLogoVersion(): Promise<number | null> {
    const stat = await fs.stat(customLogoPath).catch(() => null);
    return stat ? Math.floor(stat.mtimeMs) : null;
}
