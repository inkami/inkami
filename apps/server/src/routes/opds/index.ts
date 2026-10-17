import express from 'express';
import opds1_2Router from './v1_2.js';

const router = express.Router();

router.use('/v1.2', opds1_2Router);

export default router;
