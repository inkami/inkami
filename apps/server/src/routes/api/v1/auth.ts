import express, { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, SECURE_COOKIES } from '../../../util/env.js';
import { getDefaultShelfIds, setUserShelves } from '../../../services/shelves.js';
import logger from '../../../util/logging/logger.js';
import crypto from 'crypto';
import { db } from '../../../db/initDatabase.js';
import { sequelize } from '../../../db/sequelize.js';
import { createActivity } from '../../../services/activities.js';
import { generateOpdsPassword } from '../../../util/opdsPassword.js';
import { fetchServerSettings } from '../../../services/settings.js';
import {
    verifyTOTPToken,
    verifyHashedBackupCode,
    removeHashedBackupCode,
} from '../../../services/totpService.js';
import rateLimit from 'express-rate-limit';

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 15,
    message: { error: 'Too many login attempts, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const refreshLimiter = rateLimit({
    windowMs: 10 * 60 * 1000, // 10 minutes
    max: 120,
    message: { error: 'Too many token refresh attempts, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3,
    message: { error: 'Too many registration attempts, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const authRouter = express.Router();

/**
 * How tokens are handed to the client:
 * - `web`: access + refresh token are set as httpOnly cookies (browser / PWA)
 * - `app`: access + refresh token are returned in the response body, no cookies are set
 *   (native apps that store the tokens themselves and send `Authorization: Bearer`)
 */
type ClientType = 'web' | 'app';

const ACCESS_TTL_SECONDS = 10 * 60;
const REFRESH_TTL_DAYS = 45;
const REFRESH_TTL_MS = REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000;

const TOKEN_ISSUER = 'Inkami';
const TOKEN_AUDIENCE = 'inkami-api';

const cookieOptions = {
    httpOnly: true,
    secure: SECURE_COOKIES,
    sameSite: 'lax' as const,
};

function makeOpaqueToken(bytes: number = 32) {
    return crypto.randomBytes(bytes).toString('base64url');
}

function sha256(str: string) {
    return crypto.createHash('sha256').update(str).digest('hex');
}

function signAccessToken(user: { id: number; username: string; role: string }, sessionId: number) {
    return jwt.sign(
        {
            id: user.id,
            username: user.username,
            role: user.role,
            sid: sessionId,
            token_use: 'access',
        },
        JWT_SECRET,
        {
            expiresIn: ACCESS_TTL_SECONDS,
            issuer: TOKEN_ISSUER,
            audience: TOKEN_AUDIENCE,
            algorithm: 'HS256',
        }
    );
}

/**
 * Sends a freshly issued token pair to the client in the way that fits the client type.
 */
function sendTokens(
    res: Response,
    client: ClientType,
    accessToken: string,
    refreshToken: string,
    refreshExpiresAt: Date,
    message: string
) {
    if (client === 'app') {
        return res.json({
            message,
            tokenType: 'Bearer',
            accessToken,
            expiresIn: ACCESS_TTL_SECONDS,
            refreshToken,
            refreshExpiresAt: refreshExpiresAt.toISOString(),
        });
    }

    res.cookie('token', accessToken, { ...cookieOptions, maxAge: ACCESS_TTL_SECONDS * 1000 });
    res.cookie('refreshToken', refreshToken, { ...cookieOptions, maxAge: REFRESH_TTL_MS });

    // The refresh token stays cookie-only for web clients, the short-lived access token
    // is also returned so the SPA can send it as a bearer token.
    return res.json({ message, accessToken, expiresIn: ACCESS_TTL_SECONDS });
}

function clearAuthCookies(res: Response) {
    res.clearCookie('token', cookieOptions);
    res.clearCookie('refreshToken', cookieOptions);
}

/**
 * Reads the refresh token from the request body (app) or from the cookie (web).
 */
function readRefreshToken(req: Request): { token: string | null; client: ClientType } {
    const bodyToken = req.body?.refreshToken;
    if (typeof bodyToken === 'string' && bodyToken.length > 0) {
        return { token: bodyToken, client: 'app' };
    }
    const cookieToken = req.cookies?.refreshToken;
    return { token: typeof cookieToken === 'string' ? cookieToken : null, client: 'web' };
}

/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: Log in
 *     description: |
 *       Authenticate with username and password.
 *
 *       With `client: "web"` (default) the tokens are set as httpOnly cookies.
 *       With `client: "app"` the access and refresh token are returned in the response body
 *       and no cookies are set. Send the access token as `Authorization: Bearer <token>`.
 *
 *       If the user has 2FA enabled and neither `totpToken` nor `backupCode` is given,
 *       the server responds with `422` and `requiresTOTP: true`. Repeat the request with
 *       the same credentials and either a `totpToken` or a `backupCode`.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, password]
 *             properties:
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *               totpToken:
 *                 type: string
 *                 description: 6 digit code from the authenticator app
 *               backupCode:
 *                 type: string
 *                 description: One-time 2FA backup code
 *               client:
 *                 type: string
 *                 enum: [web, app]
 *                 default: web
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthTokens'
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       422:
 *         description: 2FA code required
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: TOTP verification required
 *                 requiresTOTP:
 *                   type: boolean
 *                   example: true
 *       429:
 *         description: Too many login attempts
 *       500:
 *         $ref: '#/components/responses/500'
 */
authRouter.post('/login', loginLimiter, async (req, res) => {
    const { username, password, totpToken, backupCode, client = 'web' } = req.body ?? {};

    try {
        if (!username || !password) {
            return res.status(400).json({
                error: 'Username and password are required',
            });
        }

        if (client !== 'web' && client !== 'app') {
            return res.status(400).json({ error: 'client must be either "web" or "app"' });
        }

        const user = await db.Users.findOne({
            where: { username },
            attributes: [
                'id',
                'username',
                'password',
                'role',
                'totp_enabled',
                'totp_secret',
                'totp_backup_codes',
            ],
        });

        if (!user) {
            return res.status(401).json({ error: 'Unknown user' });
        }

        const pwdMatch = await bcrypt.compare(password, user.getDataValue('password'));
        if (!pwdMatch) {
            const ipAddress = req.ip;
            createActivity({
                level: 'warning',
                name: `Failed login attempt for user ${username}`,
                overview: `IP Address: ${ipAddress}`,
                type: 'AuthenticationFail',
            });
            return res.status(401).json({ error: 'Invalid password' });
        }

        const totpEnabled = user.getDataValue('totp_enabled');

        if (totpEnabled) {
            if (!totpToken && !backupCode) {
                return res.status(422).json({
                    error: 'TOTP verification required',
                    requiresTOTP: true,
                });
            }

            let totpValid = false;
            let updatedBackupCodes = user.getDataValue('totp_backup_codes') || [];

            if (totpToken) {
                totpValid = verifyTOTPToken(totpToken, user.getDataValue('totp_secret'));
            } else if (backupCode) {
                totpValid = verifyHashedBackupCode(backupCode, updatedBackupCodes);
                if (totpValid) {
                    updatedBackupCodes = removeHashedBackupCode(backupCode, updatedBackupCodes);
                    await user.update({ totp_backup_codes: updatedBackupCodes });
                }
            }

            if (!totpValid) {
                const ipAddress = req.ip;
                createActivity({
                    level: 'warning',
                    name: `Failed TOTP verification for user ${username}`,
                    overview: `IP Address: ${ipAddress}`,
                    type: 'AuthenticationFail',
                });
                return res.status(401).json({ error: 'Invalid TOTP token or backup code' });
            }
        }

        const rtPlain = makeOpaqueToken(32);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + REFRESH_TTL_MS);

        const session = await db.RefreshTokens.create({
            user_id: user.getDataValue('id'),
            token_hash: sha256(rtPlain),
            issued_at: now,
            expires_at: expiresAt,
            user_agent: req.headers['user-agent'] || '',
            ip: req.ip || '',
            parent_id: null,
            child_id: null,
            consumed_at: null,
            revoked_at: null,
        });

        const accessToken = signAccessToken(
            {
                id: user.getDataValue('id'),
                username: user.getDataValue('username'),
                role: user.getDataValue('role'),
            },
            session.getDataValue('id')
        );

        return sendTokens(res, client, accessToken, rtPlain, expiresAt, 'Login successful');
    } catch (error) {
        logger.error('Login error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     summary: Refresh the access token
 *     description: |
 *       Exchange a refresh token for a new access and refresh token. The old refresh token
 *       is consumed; reusing it revokes the whole session.
 *
 *       Apps send the refresh token in the body and receive the new pair in the body.
 *       Web clients omit the body and use the `refreshToken` cookie instead.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       200:
 *         description: Tokens refreshed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthTokens'
 *       401:
 *         $ref: '#/components/responses/401'
 *       429:
 *         description: Too many refresh attempts
 *       500:
 *         $ref: '#/components/responses/500'
 */
authRouter.post('/refresh', refreshLimiter, async (req, res) => {
    const { token: rtPlain, client } = readRefreshToken(req);
    if (!rtPlain) return res.status(401).json({ error: 'Missing refresh token' });

    const rt = await db.RefreshTokens.findOne({ where: { token_hash: sha256(rtPlain) } });

    if (!rt) {
        if (client === 'web') clearAuthCookies(res);
        return res.status(401).json({ error: 'Invalid refresh token' });
    }

    const now = new Date();
    if (rt.getDataValue('expires_at') <= now || rt.getDataValue('revoked_at')) {
        if (client === 'web') clearAuthCookies(res);
        return res.status(401).json({ error: 'Refresh token expired or revoked' });
    }

    if (rt.getDataValue('consumed_at')) {
        await revokeTokenFamily(rt.getDataValue('id'));
        if (client === 'web') clearAuthCookies(res);
        return res.status(401).json({ error: 'Refresh token reuse detected' });
    }

    const user = await db.Users.findOne({
        where: { id: rt.getDataValue('user_id') },
        attributes: ['id', 'username', 'role'],
    });

    if (!user) {
        logger.error('User not found:', rt.getDataValue('user_id'));
        if (client === 'web') clearAuthCookies(res);
        return res.status(401).json({ error: 'Invalid user' });
    }

    const newRtPlain = makeOpaqueToken(32);
    const newExpiresAt = new Date(now.getTime() + REFRESH_TTL_MS);

    let newSessionId: number;
    const t = await sequelize.transaction();
    try {
        await rt.update({ consumed_at: now }, { transaction: t });
        const newRt = (
            await db.RefreshTokens.create(
                {
                    user_id: rt.getDataValue('user_id'),
                    token_hash: sha256(newRtPlain),
                    issued_at: now,
                    expires_at: newExpiresAt,
                    user_agent: req.headers['user-agent'] || '',
                    ip: req.ip || '',
                    parent_id: rt.getDataValue('id'),
                    child_id: null,
                    consumed_at: null,
                    revoked_at: null,
                },
                { transaction: t }
            )
        )?.toJSON();
        await rt.update({ child_id: newRt.id }, { transaction: t });
        await t.commit();
        newSessionId = newRt.id;
    } catch (e) {
        await t.rollback();
        logger.error('Refresh error:', e);
        return res.status(500).json({ error: 'Internal server error' });
    }

    const accessToken = signAccessToken(
        {
            id: user.getDataValue('id'),
            username: user.getDataValue('username'),
            role: user.getDataValue('role'),
        },
        newSessionId
    );

    return sendTokens(res, client, accessToken, newRtPlain, newExpiresAt, 'Refreshed');
});

async function revokeTokenFamily(tokenId: number) {
    let current = (await db.RefreshTokens.findByPk(tokenId))?.toJSON();
    const now = new Date();
    while (current) {
        if (!current.revoked_at) {
            await db.RefreshTokens.update({ revoked_at: now }, { where: { id: current.id } });
        }
        if (!current.child_id) break;
        current = (await db.RefreshTokens.findByPk(current.child_id))?.toJSON();
    }
}

/**
 * Revokes the session belonging to the refresh token in the body or cookie and clears the
 * auth cookies. Always succeeds, even if the token is unknown.
 */
export async function logout(req: Request, res: Response) {
    const { token: rtPlain } = readRefreshToken(req);
    if (rtPlain) {
        const rt = await db.RefreshTokens.findOne({ where: { token_hash: sha256(rtPlain) } });
        if (rt && !rt.getDataValue('revoked_at')) await rt.update({ revoked_at: new Date() });
    }
    clearAuthCookies(res);
}

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     summary: Log out
 *     description: |
 *       Revoke the current session. Apps send their refresh token in the body,
 *       web clients use the `refreshToken` cookie. Auth cookies are cleared.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       204:
 *         description: Logged out
 *       500:
 *         $ref: '#/components/responses/500'
 */
authRouter.post('/logout', async (req, res) => {
    try {
        await logout(req, res);
        return res.sendStatus(204);
    } catch (error) {
        logger.error('Logout error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /auth/register:
 *   post:
 *     summary: Register a new user
 *     description: |
 *       Create a new user account. The first registered user becomes admin.
 *       Further registrations are only possible if user registration is enabled.
 *       Does not log the user in.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, password, repeatPassword]
 *             properties:
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *               repeatPassword:
 *                 type: string
 *     responses:
 *       201:
 *         description: User registered
 *       400:
 *         $ref: '#/components/responses/400'
 *       429:
 *         description: Too many registration attempts
 *       500:
 *         $ref: '#/components/responses/500'
 */
authRouter.post('/register', registerLimiter, async (req, res) => {
    const serverSettings = await fetchServerSettings();

    const firstUser = await db.Users.findOne();
    if (!serverSettings.allowUserRegistration && firstUser) {
        return res.status(400).json({ error: 'User registration is not allowed.' });
    }

    const { username, password, repeatPassword } = req.body ?? {};

    if (!username || !password || !repeatPassword) {
        return res.status(400).json({ error: 'All fields are required.' });
    }

    if (password !== repeatPassword) {
        return res.status(400).json({ error: 'Passwords do not match.' });
    }

    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return res.status(400).json({
            error: 'Username can only contain alphanumeric characters and underscores.',
        });
    }

    if (username.length < 1) {
        return res.status(400).json({ error: 'Username must be at least 1 character long.' });
    }

    if (password.length < 3) {
        return res.status(400).json({ error: 'Password must be at least 3 characters long.' });
    }

    const existingUser = await db.Users.findOne({ where: { username } });
    if (existingUser) {
        return res.status(400).json({ error: 'Username already exists.' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        const opdsPassword = generateOpdsPassword();

        const newUser = await db.Users.create({
            username,
            password: hashedPassword,
            opds_password: opdsPassword,
            role: firstUser ? 'user' : 'admin',
        });

        // Admins see every shelf anyway, everyone else starts with the default shelves.
        if (firstUser) await setUserShelves(newUser.getDataValue('id'), await getDefaultShelfIds());

        return res.status(201).json({
            message: 'User registered successfully.',
            user: {
                id: newUser.getDataValue('id'),
                username: newUser.getDataValue('username'),
            },
        });
    } catch (error) {
        logger.error('Error creating user:', error);
        return res.status(500).json({ error: 'Internal server error.' });
    }
});

export default authRouter;
