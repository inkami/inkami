import type { ContentRating } from './SeriesAttributes.js';

export type UserRole = 'admin' | 'user';

export const UserRoles: UserRole[] = ['admin', 'user'];

export interface UserAttributes {
    id: number;
    username: string;
    password: string;
    created_at: Date;
    updated_at: Date;
    role: UserRole;
    opds_password: string;
    max_content_rating: ContentRating;
    totp_secret?: string;
    totp_enabled: boolean;
    totp_backup_codes?: string[];
}

export interface SanitizedUserAttributes {
    id: number;
    username: string;
    created_at: Date;
    updated_at: Date;
    role: UserRole;
    max_content_rating: ContentRating;
    totp_enabled: boolean;
    /** IDs of the shelves the user can access. Only included when admins list users. */
    shelf_ids?: number[];
}

export interface AuthUser {
    id: number;
    username: string;
    role: UserRole;
    max_content_rating: ContentRating;
}

export function sanitizeUser(user: UserAttributes): SanitizedUserAttributes {
    const { id, username, created_at, updated_at, role, max_content_rating, totp_enabled } = user;
    return {
        id,
        username,
        created_at,
        updated_at,
        role,
        max_content_rating,
        totp_enabled,
    };
}
