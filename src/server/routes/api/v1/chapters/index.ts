import express from 'express';
import singleRouter from './single.js';
import downloadRouter from './download.js';
import readerDataRouter from './readerData.js';
import firstpageRouter from './firstpage.js';
import imagesRouter from './images.js';

const router = express.Router();

router.use('/:chapterId/images', imagesRouter);
router.use('/:chapterId/firstpage', firstpageRouter);
router.use('/:chapterId/readerdata', readerDataRouter);
router.use('/:chapterId/download', downloadRouter);
router.use('/:chapterId', singleRouter);

export default router;
