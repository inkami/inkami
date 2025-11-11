import express, { Response, Request } from 'express';
import ViteExpress from 'vite-express';
import { CONFIG_PATH, PORT } from './util/env.js';
import logger from './util/logging/logger.js';
import apiv1Router from './routes/api/v1/index.js';
import { localesPath } from './util/paths.js';
import opdsRouter from './routes/opds/index.js';
import authRouter from './routes/api/v1/auth.js';
import cookieParser from 'cookie-parser';
import { authenticate } from './middleware/authenticateToken.js';
import { initDatabase } from './db/initDatabase.js';
import { createActivity } from './services/activities.js';
import { openapiSpec } from './apiDocs.js';
import swaggerUi from 'swagger-ui-express';
import path from 'node:path';
import i18next from 'i18next';
import ICU from 'i18next-icu';
import FsBackend from 'i18next-fs-backend';
import Negotiator from 'negotiator';
import cors from 'cors';
import { TokenCleanupService } from './services/TokenCleanupService.js';
import { MangaBakaDownloadService } from './services/MangaBakaDownloadService.js';
import fs from 'fs/promises';
import { initMeilisearch } from './services/meilisearch.js';
import { sequelize } from './db/sequelize.js';
import { printWelcomeBanner } from './util/ascii.js';

(async () => {
    logger.info('Starting server...');

    printWelcomeBanner();

    if (!(await fs.stat(path.join(CONFIG_PATH, 'temp')).catch(() => false))) {
        await fs.mkdir(path.join(CONFIG_PATH, 'temp'), { recursive: true });
    }

    await initDatabase();
    logger.info('Database ready.');

    initMeilisearch();

    TokenCleanupService.startScheduledCleanup();

    MangaBakaDownloadService.startScheduledDownload();
    if (!MangaBakaDownloadService.isSqliteAvailable()) {
        MangaBakaDownloadService.downloadMangabakaSqlite().catch((err) => {
            logger.error('Initial Mangabaka download failed:', err);
        });
    }

    const app = express();

    app.use(cookieParser());
    app.use(cors());
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    app.use(
        '/locales',
        express.static(localesPath, {
            maxAge: '30d',
            immutable: true,
        }),
        (_req: Request, res: Response) => {
            res.status(404).send('File not found');
        }
    );

    await i18next
        .use(ICU)
        .use(FsBackend as any)
        .init({
            backend: { loadPath: path.join(localesPath, '{{lng}}/{{ns}}.json') },
            supportedLngs: ['en', 'de', 'ja'],
            fallbackLng: 'en',
            ns: ['server'],
            defaultNS: 'server',
        });

    app.use((req, _res, next) => {
        const negotiator = new Negotiator(req);
        const lang = negotiator.language(i18next.options.supportedLngs as string[]) || 'en';
        (req as any).locale = lang;
        next();
    });

    app.get('/openapi.json', (_req, res) => res.json(openapiSpec));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

    app.use('/api/v1', apiv1Router);

    app.use('/opds', authenticate(true), opdsRouter);

    app.use(authRouter);

    app.use('/api', (req, res) => {
        res.status(404).json({
            error: 'Not Found',
            message: 'The requested resource does not exist.',
        });
    });

    createActivity({
        level: 'info',
        name: 'Server started',
        type: 'ServerStart',
    });

    ViteExpress.listen(app, PORT, () => logger.info(`Server is listening on port ${PORT}...`));

    async function handleShutdown(signal: string) {
        logger.info(`Shutting down server...`);

        await createActivity({
            level: 'info',
            name: 'Server shutdown',
            overview: `Received signal: ${signal}`,
            type: 'ServerShutdown',
        });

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
