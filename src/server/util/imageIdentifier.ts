export const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];

export const IMAGE_RE = /\.(jpg|jpeg|png|webp|gif|avif)$/i;

/**
 * Checks if a filename corresponds to a common image format.
 * @param filename The name of the file to check.
 * @returns True if the file is an image, false otherwise.
 */
export function isImageName(filename: string): boolean {
    return IMAGE_RE.test(filename);
}
