export type TagColor = 'normal' | 'yellow' | 'red';

export const TagColors: TagColor[] = ['normal', 'yellow', 'red'];

export interface TagAttributes {
    id: number;
    slug: string;
    name: string;
    color: TagColor;
    created_at?: Date;
    updated_at?: Date;
}

export interface MangaTagAttributes {
    manga_id: string;
    tag_id: number;
}
