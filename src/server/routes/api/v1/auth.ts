import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, SECURE_COOKIES } from '../../../util/env.js';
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

function makeOpaqueToken(bytes: number = 32) {
    return crypto.randomBytes(bytes).toString('base64url');
}

function sha256(str: string) {
    return crypto.createHash('sha256').update(str).digest('hex');
}

const ACCESS_TTL_SECONDS = 10 * 60;
const REFRESH_TTL_DAYS = 45;

const TOKEN_ISSUER = 'Inkami';
const TOKEN_AUDIENCE = 'inkami-api';

authRouter.get('/login', async (req, res, next) => {
    try {
        if (req.cookies.token) {
            const decoded = jwt.verify(req.cookies.token, JWT_SECRET);
            if (decoded) return res.redirect('/');
        }

        const firstUser = await db.Users.findOne();
        if (!firstUser) return res.redirect('/register');

        next();
    } catch (error) {
        logger.error('Error in login route:', error);
        next(error);
    }
});

authRouter.post('/login', loginLimiter, async (req, res) => {
    const { username, password, totpToken, backupCode } = req.body;

    try {
        if (!username || !password) {
            return res.status(400).json({
                error: 'Username and password are required',
            });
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

        const accessToken = jwt.sign(
            {
                id: user.getDataValue('id'),
                username: user.getDataValue('username'),
                role: user.getDataValue('role'),
            },
            JWT_SECRET,
            {
                expiresIn: ACCESS_TTL_SECONDS,
                issuer: TOKEN_ISSUER,
                audience: TOKEN_AUDIENCE,
                algorithm: 'HS256',
            }
        );

        const rtPlain = makeOpaqueToken(32);
        const rtHash = sha256(rtPlain);

        const now = new Date();
        const expiresAt = new Date(now.getTime() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

        await db.RefreshTokens.create({
            user_id: user.getDataValue('id'),
            token_hash: rtHash,
            issued_at: now,
            expires_at: expiresAt,
            user_agent: req.headers['user-agent'] || '',
            ip: req.ip || '',
            parent_id: null,
            child_id: null,
            consumed_at: null,
            revoked_at: null,
        });

        res.cookie('token', accessToken, {
            httpOnly: true,
            secure: SECURE_COOKIES,
            sameSite: 'lax',
            maxAge: ACCESS_TTL_SECONDS * 1000,
        });

        res.cookie('refreshToken', rtPlain, {
            httpOnly: true,
            secure: SECURE_COOKIES,
            sameSite: 'lax',
            maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
        });

        return res.json({ message: 'Login successful' });
    } catch (error) {
        logger.error('Login error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

authRouter.post('/auth/refresh', refreshLimiter, async (req, res) => {
    const rtPlain = req.cookies?.refreshToken;
    if (!rtPlain) return res.status(401).json({ error: 'Missing refresh token' });

    const rtHash = sha256(rtPlain);
    const rt = await db.RefreshTokens.findOne({ where: { token_hash: rtHash } });

    if (!rt) return res.status(401).json({ error: 'Invalid refresh token' });

    const now = new Date();
    if (rt.getDataValue('expires_at') <= now || rt.getDataValue('revoked_at')) {
        res.clearCookie('refreshToken');
        return res.status(401).json({ error: 'Refresh token expired or revoked' });
    }

    if (rt.getDataValue('consumed_at')) {
        await revokeTokenFamily(rt.getDataValue('id'));
        res.clearCookie('refreshToken');
        return res.status(401).json({ error: 'Refresh token reuse detected' });
    }

    const newRtPlain = makeOpaqueToken(32);
    const newRtHash = sha256(newRtPlain);
    const newExpiresAt = new Date(now.getTime() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    const t = await sequelize.transaction();
    try {
        await rt.update({ consumed_at: now }, { transaction: t });
        const newRt = (
            await db.RefreshTokens.create(
                {
                    user_id: rt.getDataValue('user_id'),
                    token_hash: newRtHash,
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

        const user = await db.Users.findOne({
            where: { id: rt.getDataValue('user_id') },
            attributes: ['id', 'username', 'role'],
        });

        if (!user) {
            logger.error('User not found:', rt.getDataValue('user_id'));
            return res.status(401).json({ error: 'Invalid user' });
        }

        const accessToken = jwt.sign(
            {
                id: user.getDataValue('id'),
                username: user.getDataValue('username'),
                role: user.getDataValue('role'),
            },
            JWT_SECRET,
            {
                expiresIn: ACCESS_TTL_SECONDS,
                issuer: TOKEN_ISSUER,
                audience: TOKEN_AUDIENCE,
                algorithm: 'HS256',
            }
        );

        res.cookie('token', accessToken, {
            httpOnly: true,
            secure: SECURE_COOKIES,
            sameSite: 'lax',
            maxAge: ACCESS_TTL_SECONDS * 1000,
        });
        res.cookie('refreshToken', newRtPlain, {
            httpOnly: true,
            secure: SECURE_COOKIES,
            sameSite: 'lax',
            maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
        });

        return res.json({ message: 'Refreshed' });
    } catch (e) {
        await t.rollback();
        logger.error('Refresh error:', e);
        return res.status(500).json({ error: 'Internal server error' });
    }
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

authRouter.get('/logout', async (req, res) => {
    const rtPlain = req.cookies?.refreshToken;
    if (rtPlain) {
        const rtHash = sha256(rtPlain);
        const rt = await db.RefreshTokens.findOne({ where: { token_hash: rtHash } });
        if (rt && !rt.getDataValue('revoked_at')) await rt.update({ revoked_at: new Date() });
    }
    res.clearCookie('token', {
        httpOnly: true,
        secure: SECURE_COOKIES,
        sameSite: 'lax',
    });
    res.clearCookie('refreshToken', {
        httpOnly: true,
        secure: SECURE_COOKIES,
        sameSite: 'lax',
    });
    res.redirect('/login');
});

authRouter.post('/register', registerLimiter, async (req, res) => {
    const serverSettings = await fetchServerSettings();

    const firstUser = await db.Users.findOne();
    if (!serverSettings.allowUserRegistration && firstUser) {
        return res.status(400).json({ error: 'User registration is not allowed.' });
    }

    const { username, password, repeatPassword } = req.body;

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
