export interface ShelfFolderAttributes {
    id: number;
    shelf_id: number;
    path: string;
    online: boolean;
    last_checked_at: string | null;
    seriesCount: number;
}

export interface ShelfAttributes {
    id: number;
    name: string;
    is_default: boolean;
    folders: ShelfFolderAttributes[];
}

export interface DirectoryEntry {
    name: string;
    path: string;
    unavailable: string | null;
}

export interface DirectoryListing {
    path: string;
    parent: string | null;
    unavailable: string | null;
    directories: DirectoryEntry[];
}
