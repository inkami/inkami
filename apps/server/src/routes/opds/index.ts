import express from 'express';
import opds1_2Router from './v1_2.js';
import opds2Router from './v2.js';

const router = express.Router();

router.use('/v1.2', opds1_2Router);
router.use('/v2', opds2Router);

export default router;
