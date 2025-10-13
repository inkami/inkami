import express from 'express';
import scanRouter from './scan.js';
import mangaRouter from './mangas.js';
import chaptersRouter from './chapters.js';
import userRouter from './users.js';
import readingRouter from './reading.js';
import activityRouter from './activities.js';
import sessionsRouter from './sessions.js';
import statsRouter from './stats.js';
import settingsRouter from './settings.js';
import apiKeysRouter from './apiKeys.js';
import tagsRouter from './tags.js';
import readingListsRouter from './readingLists.js';
import userSettingsRouter from './userSettings.js';
import metadataRouter from './metadata.js';

const router = express.Router();

// router.use(async (req, res, next) => {
//     res.setTimeout(3000, () => {
//         next();
//     });
// });

router.get('/status', (req, res) => {
    res.json({ status: 'ok' });
});

router.use('/scans', scanRouter);
router.use('/mangas', mangaRouter);
router.use('/chapters', chaptersRouter);
router.use('/users', userRouter);
router.use('/reading', readingRouter);
router.use('/activities', activityRouter);
router.use('/sessions', sessionsRouter);
router.use('/stats', statsRouter);
router.use('/settings', settingsRouter);
router.use('/apikeys', apiKeysRouter);
router.use('/tags', tagsRouter);
router.use('/readinglists', readingListsRouter);
router.use('/usersettings', userSettingsRouter);
router.use('/metadata', metadataRouter);

router.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: 'The requested resource does not exist.',
    });
});

export default router;
