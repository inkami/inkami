import express, { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { db } from '../../../db/initDatabase.js';
import logger from '../../../util/logging/logger.js';
import { createActivity } from '../../../services/activities.js';
import {
    generateTOTPSetup,
    verifyTOTPToken,
    hashBackupCodes,
    verifyHashedBackupCode,
    removeHashedBackupCode,
    generateBackupCodes,
} from '../../../services/totpService.js';

const totpRouter = express.Router();

totpRouter.use(authenticate());

/**
 * @openapi
 * /users/me/totp/setup:
 *   post:
 *     summary: Generate TOTP setup data
 *     description: Generate a new TOTP secret and QR code for the authenticated user.
 *     tags: [TOTP]
 *     responses:
 *       200:
 *         description: TOTP setup data generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 secret:
 *                   type: string
 *                   description: The TOTP secret (base32 encoded)
 *                 qrCodeUrl:
 *                   type: string
 *                   description: The otpauth:// URL for QR code generation
 *                 backupCodes:
 *                   type: array
 *                   items:
 *                     type: string
 *                   description: Backup codes for account recovery
 *       401:
 *         $ref: '#/components/responses/401'
 *       409:
 *         description: TOTP is already enabled
 *       500:
 *         $ref: '#/components/responses/500'
 */
totpRouter.post('/setup', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        if (!user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const userData = await db.Users.findOne({
            where: { id: user.id },
            attributes: ['id', 'username', 'totp_enabled'],
        });

        if (!userData) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (userData.getDataValue('totp_enabled')) {
            return res.status(409).json({ error: 'TOTP is already enabled' });
        }

        const setupData = await generateTOTPSetup(userData.getDataValue('username'));

        // secret will be stored when the user verifies
        return res.json(setupData);
    } catch (error) {
        logger.error('Error generating TOTP setup:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @openapi
 * /users/me/totp/enable:
 *   post:
 *     summary: Enable TOTP authentication
 *     description: Verify TOTP token and enable TOTP authentication for the user.
 *     tags: [TOTP]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - secret
 *               - token
 *               - backupCodes
 *             properties:
 *               secret:
 *                 type: string
 *                 description: The TOTP secret to verify
 *               token:
 *                 type: string
 *                 description: The 6-digit TOTP token
 *               backupCodes:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Backup codes for recovery
 *     responses:
 *       200:
 *         description: TOTP enabled successfully
 *       400:
 *         description: Invalid token or validation error
 *       401:
 *         $ref: '#/components/responses/401'
 *       409:
 *         description: TOTP is already enabled
 *       500:
 *         $ref: '#/components/responses/500'
 */
totpRouter.post(
    '/enable',
    [
        body('secret').isString().notEmpty().withMessage('TOTP secret is required'),
        body('token')
            .isString()
            .isLength({ min: 6, max: 6 })
            .matches(/^[0-9]{6}$/)
            .withMessage('Token must be a 6-digit number'),
        body('backupCodes').isArray({ min: 1 }).withMessage('Backup codes are required'),
    ],
    async (req: Request, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation failed',
                    details: errors.array(),
                });
            }

            const user = (req as any).user;
            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const { secret, token, backupCodes } = req.body;

            const userData = await db.Users.findOne({
                where: { id: user.id },
                attributes: ['id', 'username', 'totp_enabled'],
            });

            if (!userData) {
                return res.status(404).json({ error: 'User not found' });
            }

            if (userData.getDataValue('totp_enabled')) {
                return res.status(409).json({ error: 'TOTP is already enabled' });
            }

            if (!verifyTOTPToken(token, secret)) {
                return res.status(400).json({ error: 'Invalid TOTP token' });
            }

            const hashedBackupCodes = hashBackupCodes(backupCodes);

            await userData.update({
                totp_secret: secret,
                totp_enabled: true,
                totp_backup_codes: hashedBackupCodes,
            });

            createActivity({
                level: 'info',
                name: 'TOTP authentication enabled',
                overview: `User "${userData.getDataValue('username')}" enabled TOTP`,
                type: 'UserUpdated',
                userId: user.id,
            });

            return res.json({ message: 'TOTP enabled successfully' });
        } catch (error) {
            logger.error('Error enabling TOTP:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @openapi
 * /users/me/totp/disable:
 *   post:
 *     summary: Disable TOTP authentication
 *     description: Disable TOTP authentication for the user.
 *     tags: [TOTP]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - password
 *             properties:
 *               password:
 *                 type: string
 *                 description: User's current password for verification
 *               token:
 *                 type: string
 *                 description: Current TOTP token (optional if backup code is provided)
 *               backupCode:
 *                 type: string
 *                 description: Backup code (optional if TOTP token is provided)
 *     responses:
 *       200:
 *         description: TOTP disabled successfully
 *       400:
 *         description: Invalid credentials or validation error
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         description: TOTP is not enabled
 *       500:
 *         $ref: '#/components/responses/500'
 */
totpRouter.post(
    '/disable',
    [
        body('password').isString().notEmpty().withMessage('Password is required'),
        body('token')
            .optional()
            .isString()
            .matches(/^[0-9]{6}$/),
        body('backupCode').optional().isString(),
    ],
    async (req: Request, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation failed',
                    details: errors.array(),
                });
            }

            const user = (req as any).user;
            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const { password, token, backupCode } = req.body;

            const userData = await db.Users.findOne({
                where: { id: user.id },
                attributes: [
                    'id',
                    'username',
                    'password',
                    'totp_enabled',
                    'totp_secret',
                    'totp_backup_codes',
                ],
            });

            if (!userData) {
                return res.status(404).json({ error: 'User not found' });
            }

            if (!userData.getDataValue('totp_enabled')) {
                return res.status(404).json({ error: 'TOTP is not enabled' });
            }

            const bcrypt = await import('bcrypt');
            const passwordValid = await bcrypt.compare(password, userData.getDataValue('password'));
            if (!passwordValid) {
                return res.status(400).json({ error: 'Invalid password' });
            }

            let authValid = false;
            let updatedBackupCodes = userData.getDataValue('totp_backup_codes') || [];

            if (token) {
                authValid = verifyTOTPToken(token, userData.getDataValue('totp_secret'));
            } else if (backupCode) {
                authValid = verifyHashedBackupCode(backupCode, updatedBackupCodes);
                if (authValid) {
                    updatedBackupCodes = removeHashedBackupCode(backupCode, updatedBackupCodes);
                }
            }

            if (!authValid) {
                return res.status(400).json({ error: 'Invalid TOTP token or backup code' });
            }

            await userData.update({
                totp_secret: null,
                totp_enabled: false,
                totp_backup_codes: null,
            });

            createActivity({
                level: 'warning',
                name: 'TOTP authentication disabled',
                overview: `User "${userData.getDataValue('username')}" disabled TOTP`,
                type: 'UserUpdated',
                userId: user.id,
            });

            return res.json({ message: 'TOTP disabled successfully' });
        } catch (error) {
            logger.error('Error disabling TOTP:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @openapi
 * /users/me/totp/backup-codes:
 *   post:
 *     summary: Regenerate backup codes
 *     description: Generate new backup codes for the user.
 *     tags: [TOTP]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - password
 *             properties:
 *               password:
 *                 type: string
 *                 description: User's current password for verification
 *               token:
 *                 type: string
 *                 description: Current TOTP token
 *     responses:
 *       200:
 *         description: Backup codes regenerated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 backupCodes:
 *                   type: array
 *                   items:
 *                     type: string
 *                   description: New backup codes
 *       400:
 *         description: Invalid credentials or validation error
 *       401:
 *         $ref: '#/components/responses/401'
 *       404:
 *         description: TOTP is not enabled
 *       500:
 *         $ref: '#/components/responses/500'
 */
totpRouter.post(
    '/backup-codes',
    [
        body('password').isString().notEmpty().withMessage('Password is required'),
        body('token')
            .isString()
            .isLength({ min: 6, max: 6 })
            .matches(/^[0-9]{6}$/)
            .withMessage('Token must be a 6-digit number'),
    ],
    async (req: Request, res: Response) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    error: 'Validation failed',
                    details: errors.array(),
                });
            }

            const user = (req as any).user;
            if (!user) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const { password, token } = req.body;

            const userData = await db.Users.findOne({
                where: { id: user.id },
                attributes: ['id', 'username', 'password', 'totp_enabled', 'totp_secret'],
            });

            if (!userData) {
                return res.status(404).json({ error: 'User not found' });
            }

            if (!userData.getDataValue('totp_enabled')) {
                return res.status(404).json({ error: 'TOTP is not enabled' });
            }

            const bcrypt = await import('bcrypt');
            const passwordValid = await bcrypt.compare(password, userData.getDataValue('password'));
            if (!passwordValid) {
                return res.status(400).json({ error: 'Invalid password' });
            }

            if (!verifyTOTPToken(token, userData.getDataValue('totp_secret'))) {
                return res.status(400).json({ error: 'Invalid TOTP token' });
            }

            const newBackupCodes = generateBackupCodes();
            const hashedBackupCodes = hashBackupCodes(newBackupCodes);

            await userData.update({
                totp_backup_codes: hashedBackupCodes,
            });

            createActivity({
                level: 'info',
                name: 'TOTP backup codes regenerated',
                overview: `User "${userData.getDataValue('username')}" regenerated backup codes`,
                type: 'UserUpdated',
                userId: user.id,
            });

            return res.json({ backupCodes: newBackupCodes });
        } catch (error) {
            logger.error('Error regenerating backup codes:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @openapi
 * /users/me/totp/status:
 *   get:
 *     summary: Get TOTP status
 *     description: Check if TOTP is enabled for the authenticated user.
 *     tags: [TOTP]
 *     responses:
 *       200:
 *         description: TOTP status retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 enabled:
 *                   type: boolean
 *                   description: Whether TOTP is enabled
 *                 backupCodesCount:
 *                   type: integer
 *                   description: Number of remaining backup codes
 *       401:
 *         $ref: '#/components/responses/401'
 *       500:
 *         $ref: '#/components/responses/500'
 */
totpRouter.get('/status', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        if (!user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const userData = await db.Users.findOne({
            where: { id: user.id },
            attributes: ['totp_enabled', 'totp_backup_codes'],
        });

        if (!userData) {
            return res.status(404).json({ error: 'User not found' });
        }

        const backupCodes = userData.getDataValue('totp_backup_codes') || [];

        return res.json({
            enabled: userData.getDataValue('totp_enabled'),
            backupCodesCount: Array.isArray(backupCodes) ? backupCodes.length : 0,
        });
    } catch (error) {
        logger.error('Error fetching TOTP status:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

export default totpRouter;
