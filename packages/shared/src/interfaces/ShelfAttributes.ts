export interface ShelfFolderAttributes {
    id: number;
    shelf_id: number;
    path: string;
    online: boolean;
    last_checked_at: string | null;
    mangaCount: number;
}

export interface ShelfAttributes {
    id: number;
    name: string;
    is_default: boolean;
    folders: ShelfFolderAttributes[];
}
