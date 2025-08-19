import { ContentRating } from "./MangaAttributes.js";

export type UserRole = "admin" | "user";

export const UserRoles: UserRole[] = ["admin", "user"];

export interface UserAttributes {
    id: number;
    username: string;
    profile_picture?: string | null;
    password: string;
    created_at: Date;
    updated_at: Date;
    role: UserRole;
    opds_password: string;
    max_content_rating: ContentRating;
}

export interface SanitizedUserAttributes {
    id: number;
    username: string;
    profile_picture?: string | null;
    created_at: Date;
    updated_at: Date;
    role: UserRole;
    max_content_rating: ContentRating;
}

export function sanitizeUser(user: UserAttributes): SanitizedUserAttributes {
    const {
        id,
        username,
        profile_picture,
        created_at,
        updated_at,
        role,
        max_content_rating,
    } = user;
    return {
        id,
        username,
        profile_picture: profile_picture || null,
        created_at,
        updated_at,
        role,
        max_content_rating,
    };
}
