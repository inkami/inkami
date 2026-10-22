import { nanoid } from 'nanoid';

export function generateSeriesId(): string {
    return nanoid(12);
}

export function generateBookId(): string {
    return nanoid(12);
}
