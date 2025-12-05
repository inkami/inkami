import express, { Response, Request } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import path from 'node:path';
import i18next from 'i18next';
import ICU from 'i18next-icu';
import FsBackend from 'i18next-fs-backend';
import Negotiator from 'negotiator';
import { TRUST_PROXY } from './util/env.js';
import logger from './util/logging/logger.js';

export type CreateAppOptions = {
    /** initialize i18next */
    initI18n?: boolean;
};

/**
 * create an express application and wire middleware and routes.
 */
export async function createApp(options: CreateAppOptions = {}) {
    const { initI18n = false } = options;

    const app = express();

    app.set('trust proxy', TRUST_PROXY);
    logger.info(`Set trust proxy to: ${TRUST_PROXY}`);

    app.use(cookieParser());
    app.use(cors());
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    app.use((req, _res, next) => {
        (req as any).locale = 'en';
        next();
    });

    // import lazily so module-load side-effects happen after `test/setup.ts` runs
    const [{ openapiSpec }, swaggerUi, { localesPath }] = await Promise.all([
        import('./apiDocs.js'),
        import('swagger-ui-express'),
        import('./util/paths.js'),
    ]);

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

    if (initI18n) {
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
    }

    app.get('/openapi.json', (_req, res) => res.json(openapiSpec));
    app.use('/api/docs', (swaggerUi as any).serve, (swaggerUi as any).setup(openapiSpec));

    const [{ default: apiv1Router }, { default: authRouter }] = await Promise.all([
        import('./routes/api/v1/index.js'),
        import('./routes/api/v1/auth.js'),
    ]);

    app.use('/api/v1', apiv1Router);
    app.use(authRouter);

    app.use('/api', (req, res) => {
        res.status(404).json({
            error: 'Not Found',
            message: 'The requested resource does not exist.',
        });
    });

    app.get('/health', (_req, res) => {
        res.status(200).json({ ok: true });
    });

    return app;
}

export default createApp;
