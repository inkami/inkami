import { Request, Response, NextFunction } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { JWT_SECRET } from '../util/env.js';
import crypto from 'crypto';
import logger from '../util/logging/logger.js';
import { db } from '../db/initDatabase.js';
import { constantTimeEqualHex, hashApiKey } from '../services/apiKeyHelpers.js';
import { ContentRating } from '@inkami/shared/interfaces/SeriesAttributes';

const TOKEN_ISSUER = 'Inkami';
const TOKEN_AUDIENCE = 'inkami-api';

const JWT_VERIFY_OPTS = {
    algorithm: 'HS256',
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
    clockTolerance: 5, // seconds of skew
};

type AccessClaims = JwtPayload & {
    id: string;
    username?: string;
    role?: string;
    token_use?: 'access';
    sid?: number;
};

function verifyJwtAsync<T = any>(token: string, secret: string): Promise<T> {
    return new Promise((resolve, reject) => {
        jwt.verify(token, secret, JWT_VERIFY_OPTS, (err, decoded) => {
            if (err) return reject(err);
            resolve(decoded as T);
        });
    });
}

/**
 * Compares two buffers for equality in a timing-safe manner.
 * @param a The first buffer.
 * @param b The second buffer.
 * @returns True if the buffers are equal, false otherwise.
 */
function safeEqual(a: Buffer, b: Buffer) {
    if (a.length !== b.length) {
        const dummy = crypto.randomBytes(Math.max(a.length, b.length));
        crypto.timingSafeEqual(
            Buffer.concat([a, Buffer.alloc(dummy.length - a.length)]),
            Buffer.concat([dummy, Buffer.alloc(a.length ? 0 : 1)])
        );
        return false;
    }
    return crypto.timingSafeEqual(a, b);
}

async function validateOpdsUser(username: string, password: string) {
    const user = await db.Users.findOne({
        where: { username },
        attributes: ['id', 'username', 'role', 'max_content_rating', 'opds_password'],
    });
    if (!user) return null;

    const storedPassword = user.getDataValue('opds_password') ?? '';
    const passwordsMatch = safeEqual(Buffer.from(password), Buffer.from(storedPassword));
    if (!passwordsMatch) return null;

    return {
        id: user.getDataValue('id'),
        username: user.getDataValue('username'),
        role: user.getDataValue('role'),
        max_content_rating: user.getDataValue('max_content_rating'),
    };
}

export function authenticate(allowBasicAuth: boolean = false) {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            const authHeader = req.headers['authorization'] ?? '';
            const apiKeyHeader = req.headers['x-api-key'];

            // 1) API key auth (from dedicated header)
            if (typeof apiKeyHeader === 'string' && apiKeyHeader.length > 0) {
                const tokenHash = hashApiKey(apiKeyHeader);
                const record = await db.ApiKeys.findOne({
                    where: { hashed_key: tokenHash },
                    include: [
                        {
                            model: db.Users,
                            as: 'User',
                            attributes: ['id', 'username', 'role', 'max_content_rating'],
                        },
                    ],
                });

                if (
                    !record ||
                    !constantTimeEqualHex(record.getDataValue('hashed_key'), tokenHash)
                ) {
                    return res.status(401).json({ error: 'Unauthorized' });
                }

                const user = record.get('User') as {
                    id: string;
                    username: string;
                    role: string;
                    max_content_rating: ContentRating;
                };

                (req as any).user = {
                    id: user.id,
                    username: user.username,
                    role: user.role,
                    max_content_rating: user.max_content_rating,
                };

                return next();
            }

            // 2) Bearer access token (prefer header; avoid cookie here to reduce CSRF risk)
            let accessToken: string | null = null;
            if (authHeader.startsWith('Bearer ')) {
                accessToken = authHeader.slice('Bearer '.length).trim();
            } else {
                const cookieToken = (req as any).cookies?.token as string | undefined;
                accessToken = cookieToken ?? null;
            }

            if (accessToken) {
                try {
                    const decoded = await verifyJwtAsync<AccessClaims>(accessToken, JWT_SECRET);

                    if (decoded.token_use && decoded.token_use !== 'access') {
                        return res.status(403).json({ error: 'Forbidden' });
                    }

                    const currentUserData = await db.Users.findOne({
                        where: { id: decoded.id },
                        attributes: ['id', 'username', 'role', 'max_content_rating'],
                    });

                    if (!currentUserData) {
                        return res.sendStatus(404);
                    }

                    (req as any).user = currentUserData;
                    (req as any).sessionId = decoded.sid;
                    return next();
                } catch (err) {
                    const message = err instanceof Error ? err.message : 'Unknown error';
                    logger.warn('JWT verification error:', message);
                    return res.status(401).json({ error: 'Unauthorized' });
                }
            }

            // 3) Optional Basic auth (OPDS endpoints only)
            if (allowBasicAuth && authHeader.startsWith('Basic ')) {
                const base64Credentials = authHeader.slice('Basic '.length).trim();
                const ascii = Buffer.from(base64Credentials, 'base64').toString('utf8');
                const sep = ascii.indexOf(':');
                const username = sep >= 0 ? ascii.slice(0, sep) : '';
                const password = sep >= 0 ? ascii.slice(sep + 1) : '';

                const user = await validateOpdsUser(username, password);
                if (!user) {
                    res.setHeader('WWW-Authenticate', 'Basic realm="OPDS"');
                    return res.status(401).json({ error: 'Unauthorized' });
                }
                (req as any).user = user;
                return next();
            }

            // No (usable) credentials: challenge so Basic-auth clients retry with credentials
            if (allowBasicAuth) res.setHeader('WWW-Authenticate', 'Basic realm="OPDS"');
            return res.status(401).json({ error: 'Unauthorized' });
        } catch (err) {
            logger.error('Authentication error:', err);
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };
}
