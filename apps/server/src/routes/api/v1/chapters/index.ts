import express from 'express';
import singleRouter from './single.js';
import downloadRouter from './download.js';
import readerDataRouter from './readerData.js';
import firstpageRouter from './cover.js';
import imagesRouter from './images.js';
import pagesArchiveRouter from './pagesArchive.js';

const router = express.Router();

router.use('/:chapterId/images', imagesRouter);
router.use('/:chapterId/cover', firstpageRouter);
router.use('/:chapterId/readerdata', readerDataRouter);
router.use('/:chapterId/download', downloadRouter);
router.use('/:chapterId/pages-archive', pagesArchiveRouter);
router.use('/:chapterId', singleRouter);

export default router;
