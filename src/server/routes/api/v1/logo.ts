import express from 'express';
import { fetchServerSettings } from '../../../services/settings.js';

const logoRouter = express.Router();

const getLogoUrlFromSlug = (slug: string | undefined): string => {
    switch (slug) {
        case 'inkami-blue':
            return '/logo_blue.svg';
        case 'inkami-purple':
            return '/logo_purple.svg';
        case 'inkami-coral':
            return '/logo_coral.svg';
        case 'inkami-sakura':
            return '/logo_sakura.svg';
        default:
            return '/logo.svg';
    }
};

logoRouter.get('/', async (req, res) => {
    const settings = await fetchServerSettings();
    const logoUrl = getLogoUrlFromSlug(settings.theme?.slug);
    res.status(301).redirect(logoUrl);
});

export default logoRouter;
