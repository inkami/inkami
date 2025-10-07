import { IMAGE_EXTENSIONS } from './imageIdentifier.js';
import fs from 'fs';

export function findCoverPath(basePath: string): string | null {
    for (const ext of IMAGE_EXTENSIONS) {
        const cleanExt = ext.startsWith('.') ? ext.slice(1) : ext;
        const candidate = basePath.endsWith('.')
            ? `${basePath}${cleanExt}`
            : `${basePath}.${cleanExt}`;
        if (fs.existsSync(candidate)) return candidate;
    }
    return null;
}
