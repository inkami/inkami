import express from 'express';
import singleRouter from './single.js';
import downloadRouter from './download.js';
import readerDataRouter from './readerData.js';
import firstpageRouter from './cover.js';
import imagesRouter from './images.js';
import pagesArchiveRouter from './pagesArchive.js';

const router = express.Router();

router.use('/:bookId/images', imagesRouter);
router.use('/:bookId/cover', firstpageRouter);
router.use('/:bookId/readerdata', readerDataRouter);
router.use('/:bookId/download', downloadRouter);
router.use('/:bookId/pages-archive', pagesArchiveRouter);
router.use('/:bookId', singleRouter);

export default router;
