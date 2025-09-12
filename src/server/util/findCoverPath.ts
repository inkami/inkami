import { IMAGE_EXTENSIONS } from './imageIdentifier.js';
import fs from 'fs';

export function findCoverPath(basePath: string): string | null {
    for (const ext of IMAGE_EXTENSIONS) {
        const candidate = `${basePath}${ext}`;
        if (fs.existsSync(candidate)) return candidate;
    }
    return null;
}
