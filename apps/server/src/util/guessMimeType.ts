import path from 'path';

/**
 * Guesses the MIME type based on the file extension.
 * @param fileName The name of the file to guess the MIME type for.
 * @returns The guessed MIME type.
 */
export function guessMimeType(fileName: string): string {
    const ext = path.extname(fileName).toLowerCase();

    switch (ext) {
        case '.jpg':
        case '.jpeg':
            return 'image/jpeg';
        case '.png':
            return 'image/png';
        case '.webp':
            return 'image/webp';
        case '.gif':
            return 'image/gif';
        case '.avif':
            return 'image/avif';
        default:
            return 'application/octet-stream';
    }
}
