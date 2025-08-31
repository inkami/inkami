import express, { Response, Request } from 'express';
import ViteExpress from 'vite-express';
import { PORT } from './util/env.js';
import logger from './util/logging/logger.js';
import apiRouter from './routes/api.js';
import { dataPath } from './util/paths.js';
import opdsRouter from './routes/opds/index.js';
import authRouter from './routes/auth.js';
import cookieParser from 'cookie-parser';
import { authenticate } from './middleware/authenticateToken.js';
import { initDatabase } from './db/initDatabase.js';
import { createActivity } from './features/activities.js';
import { openapiSpec } from './docs.js';
import swaggerUi from 'swagger-ui-express';

(async () => {
    await initDatabase();
    logger.info('Database ready.');

    const app = express();

    app.use(cookieParser());
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    app.get('/openapi.json', (_req, res) => res.json(openapiSpec));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

    app.use(
        '/data',
        authenticate(true),
        express.static(dataPath),
        (req: Request, res: Response) => {
            res.status(404).send('File not found');
        }
    );

    app.use('/api', apiRouter);

    app.use('/opds', authenticate(true), opdsRouter);

    app.use(authRouter);

    createActivity({
        level: 'info',
        name: 'Server started',
        type: 'ServerStart',
    });

    ViteExpress.listen(app, PORT, () => logger.info(`Server is listening on port ${PORT}...`));
})();
