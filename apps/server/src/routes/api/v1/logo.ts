import express, { Request, Response } from 'express';
import fs from 'fs/promises';
import path from 'path';
import multer from 'multer';
import sharp from 'sharp';
import { authenticate } from '../../../middleware/authenticateToken.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { getLogoVersion } from '../../../services/branding.js';
import { customLogoPath, tempPath } from '../../../util/paths.js';
import logger from '../../../util/logging/logger.js';

const LOGO_SIZE = 512;

const logoRouter = express.Router();

const upload = multer({
    dest: tempPath,
    fileFilter: (_, file, cb) =>
        cb(
            null,
            /^(image\/jpeg|image\/png|image\/webp|image\/gif|image\/svg\+xml)$/.test(file.mimetype)
        ),
    limits: { fileSize: 5 * 1024 * 1024 },
});

/**
 * @openapi
 * /logo:
 *   get:
 *     summary: Get the server logo
 *     description: Returns the custom logo as PNG, or redirects to the default Inkami logo.
 *     tags: [Branding]
 *     responses:
 *       200:
 *         description: The custom logo
 *         content:
 *           image/png: {}
 *       302:
 *         description: Redirect to the default logo
 */
logoRouter.get('/', async (req, res) => {
    if ((await getLogoVersion()) === null) {
        res.set('Cache-Control', 'no-cache');
        return res.redirect(302, '/logo.svg');
    }
    // Clients bust the cache with ?v=<logoVersion> from /about, so a versioned URL never changes.
    res.set('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.sendFile(customLogoPath);
});

/**
 * @openapi
 * /logo:
 *   put:
 *     summary: Upload a custom server logo
 *     description: The image is fitted into a transparent 512×512 PNG.
 *     tags: [Branding]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               logo:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Logo updated
 *       400:
 *         $ref: '#/components/responses/400'
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 *       500:
 *         $ref: '#/components/responses/500'
 */
logoRouter.put(
    '/',
    authenticate(),
    requireRole('admin'),
    upload.single('logo'),
    async (req: Request, res: Response) => {
        const file = req.file;
        if (!file) return res.status(400).json({ error: 'No image uploaded' });

        try {
            await fs.mkdir(path.dirname(customLogoPath), { recursive: true });
            await sharp(file.path, { density: 300 })
                .resize(LOGO_SIZE, LOGO_SIZE, {
                    fit: 'contain',
                    background: { r: 0, g: 0, b: 0, alpha: 0 },
                })
                .png()
                .toFile(customLogoPath);
            res.json({ logoVersion: await getLogoVersion() });
        } catch (err) {
            logger.error('Error saving custom logo:', err);
            res.status(400).json({ error: 'Could not read the uploaded image' });
        } finally {
            await fs.unlink(file.path).catch(() => {});
        }
    }
);

/**
 * @openapi
 * /logo:
 *   delete:
 *     summary: Reset to the default Inkami logo
 *     tags: [Branding]
 *     responses:
 *       204:
 *         description: Custom logo removed
 *       401:
 *         $ref: '#/components/responses/401'
 *       403:
 *         $ref: '#/components/responses/403'
 */
logoRouter.delete('/', authenticate(), requireRole('admin'), async (req, res) => {
    await fs.rm(customLogoPath, { force: true });
    res.status(204).end();
});

export default logoRouter;
