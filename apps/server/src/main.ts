import ViteExpress from 'vite-express';
import { CONFIG_PATH, isProduction, PORT } from './util/env.js';
import logger from './util/logging/logger.js';
import opdsRouter from './routes/opds/index.js';
import { createApp } from './app.js';
import path from 'node:path';
import { authenticate } from './middleware/authenticateToken.js';
import { initDatabase } from './db/initDatabase.js';
import { createActivity } from './services/activities.js';
import { TokenCleanupService } from './services/TokenCleanupService.js';
import { MangaBakaDownloadService } from './services/MangaBakaDownloadService.js';
import fs from 'fs/promises';
import { initMeilisearch } from './services/meilisearch.js';
import { sequelize } from './db/sequelize.js';
import { printWelcomeBanner } from './util/ascii.js';
import { startGoScanner, stopGoScanner } from './services/scans/goScanner.js';
import { startFolderChecks } from './services/shelves.js';
import { startSolidCacheCleanup } from './services/fileExtractors/cbrFileExtractor.js';
import { webPath } from './util/paths.js';

let isShuttingDown = false;

(async () => {
    logger.info('Starting server...');

    printWelcomeBanner();

    if (!(await fs.stat(path.join(CONFIG_PATH, 'temp')).catch(() => false))) {
        await fs.mkdir(path.join(CONFIG_PATH, 'temp'), { recursive: true });
    }

    await initDatabase();
    logger.info('Database ready.');

    initMeilisearch();

    await startGoScanner();

    await startFolderChecks();

    await startSolidCacheCleanup();

    TokenCleanupService.startScheduledCleanup();

    MangaBakaDownloadService.startScheduledDownload();
    if (!MangaBakaDownloadService.isSqliteAvailable()) {
        MangaBakaDownloadService.downloadMangabakaSqlite().catch((err) => {
            logger.error('Initial Mangabaka download failed:', err);
        });
    }

    const app = await createApp({ initI18n: true });

    app.use('/opds', authenticate(true), opdsRouter);

    createActivity({
        level: 'info',
        name: 'Server started',
        type: 'ServerStart',
    });

    // The client lives in apps/web. In production its build is served without loading Vite.
    ViteExpress.config(
        isProduction
            ? { inlineViteConfig: { root: webPath, build: { outDir: 'dist' } } }
            : { viteConfigFile: path.join(webPath, 'vite.config.ts') }
    );
    ViteExpress.listen(app, PORT, () => logger.info(`Server is listening on port ${PORT}...`));

    async function handleShutdown(signal: string) {
        if (isShuttingDown) return;
        isShuttingDown = true;

        logger.info(`Shutting down server...`);

        await createActivity({
            level: 'info',
            name: 'Server shutdown',
            overview: `Received signal: ${signal}`,
            type: 'ServerShutdown',
        });

        stopGoScanner();

        try {
            await sequelize.close();
            logger.info('Database connection closed.');
        } catch (err) {
            logger.error('Error closing database connection:', err);
        }

        logger.info('Shutdown complete. Goodbye!');

        process.exit(0);
    }

    process.on('SIGINT', () => handleShutdown('SIGINT'));
    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
})();
