import express from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../util/env.js';
import logger from '../util/logging/logger.js';
import { db } from '../db/initDatabase.js';

/**
 * Server-side guards for SPA pages
 */
const webRouter = express.Router();

webRouter.get('/login', async (req, res, next) => {
    try {
        if (req.cookies?.token) {
            try {
                jwt.verify(req.cookies.token, JWT_SECRET);
                return res.redirect('/');
            } catch {
                // expired or invalid token, show the login page
            }
        }

        const firstUser = await db.Users.findOne();
        if (!firstUser) return res.redirect('/register');

        next();
    } catch (error) {
        logger.error('Error in login route:', error);
        next(error);
    }
});

export default webRouter;
