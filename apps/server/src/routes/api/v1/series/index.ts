import express from 'express';
import listRouter from './list.js';
import filtersRouter from './filters.js';
import searchRouter from './search.js';
import singleRouter from './single.js';
import booksRouter from './books.js';
import coversRouter from './covers.js';

const router = express.Router();

router.use('/', listRouter);
router.use('/filters', filtersRouter);
router.use('/search', searchRouter);
router.use('/:seriesId/cover', coversRouter);
router.use('/:seriesId/books', booksRouter);
router.use('/:seriesId', singleRouter);

export default router;
