export interface RefreshTokensAttributes {
    id: string;
    user_id: string;
    token_hash: string;
    user_agent: string;
    ip: string;
    issued_at: Date;
    expires_at: Date;
    parent_id: number | null;
    child_id: number | null;
    consumed_at: Date | null;
    revoked_at: Date | null;
    current?: boolean;
}
