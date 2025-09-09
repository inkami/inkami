export const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];

export function isImageName(filename: string): boolean {
    return /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(filename);
}
