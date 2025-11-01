import express from 'express';
import listRouter from './list.js';
import filtersRouter from './filters.js';
import searchRouter from './search.js';
import singleRouter from './single.js';
import chaptersRouter from './chapters.js';
import coversRouter from './covers.js';

const router = express.Router();

router.use('/', listRouter);
router.use('/filters', filtersRouter);
router.use('/search', searchRouter);
router.use('/:mangaId/cover', coversRouter);
router.use('/:mangaId/chapters', chaptersRouter);
router.use('/:mangaId', singleRouter);

export default router;
