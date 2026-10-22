import { nanoid } from 'nanoid';

export function generateMangaId(): string {
    return nanoid(12);
}

export function generateBookId(): string {
    return nanoid(12);
}
