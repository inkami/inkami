import express from 'express';
import { Op } from 'sequelize';
import { Feed, Publication } from 'opds-ts/v2';
import { db } from '../../db/initDatabase.js';
import { findVisibleSeries, visibleSeriesWhere } from '../../services/access.js';
import { fetchServerSettings } from '../../services/settings.js';
import { BOOK_ORDER } from '../../services/bookOrder.js';
import { formatBookLabel } from '@inkami/shared/bookLabel';

const router = express.Router();

const OPDS_JSON = 'application/opds+json';
const PAGE_SIZE = 50;

const MIME_MAP: Record<string, string> = {
    cbz: 'application/x-cbz',
    folder: 'application/zip',
};

const bookImageUrl = (bookId: string, pageNumber: string) =>
    `/api/v1/books/${bookId}/images/${pageNumber}?format=jpeg`;

function sendFeed(req: express.Request, res: express.Response, feed: Feed) {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    res.type(OPDS_JSON).send(feed.toJson({ baseUrl, prettyPrint: false }));
}

router.get('/', async (req, res) => {
    const settings = await fetchServerSettings();
    const feed = new Feed(settings.serverName || 'Inkami')
        .addSelfLink('/opds/v2', OPDS_JSON)
        .addSearchLink('/opds/v2/series{?query}', OPDS_JSON)
        .addNavigation('/opds/v2/series', 'All Series', 'subsection', OPDS_JSON);
    sendFeed(req, res, feed);
});

router.get('/series', async (req, res) => {
    const user = (req as any).user;
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const query = typeof req.query.query === 'string' ? req.query.query.trim() : '';

    const visible = await visibleSeriesWhere(user);
    const where = query
        ? {
              [Op.and]: [
                  visible,
                  {
                      [Op.or]: [
                          { title: { [Op.like]: `%${query}%` } },
                          { display_title: { [Op.like]: `%${query}%` } },
                      ],
                  },
              ],
          }
        : visible;

    const { rows, count } = await db.Series.findAndCountAll({
        where,
        order: [['title', 'ASC']],
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
    });

    const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
    const pageHref = (p: number) =>
        `/opds/v2/series?page=${p}${query ? `&query=${encodeURIComponent(query)}` : ''}`;

    const feed = new Feed(query ? `Search: ${query}` : 'All Series')
        .addSelfLink(pageHref(page), OPDS_JSON)
        .addLink({ href: '/opds/v2', title: 'Home', rel: 'start', type: OPDS_JSON })
        .addSearchLink('/opds/v2/series{?query}', OPDS_JSON)
        .setPagination({ numberOfItems: count, itemsPerPage: PAGE_SIZE, currentPage: page })
        .addPaginationLinks({
            first: pageHref(1),
            last: pageHref(lastPage),
            ...(page > 1 ? { previous: pageHref(page - 1) } : {}),
            ...(page < lastPage ? { next: pageHref(page + 1) } : {}),
        });

    for (const series of rows) {
        const id = series.getDataValue('id');
        const title = series.getDataValue('display_title') || series.getDataValue('title');
        const author = series.getDataValue('author');
        const description = series.getDataValue('description');
        const pub = new Publication(`urn:inkami:series:${id}`, title)
            .setType('https://schema.org/ComicSeries')
            .setModified(new Date(series.getDataValue('updated_at')).toISOString())
            .addLink({
                href: `/opds/v2/series/${id}`,
                type: OPDS_JSON,
                rel: 'subsection',
                title,
            })
            .addImage(`/api/v1/series/${id}/cover?format=jpeg`, 'image/jpeg');
        if (author) pub.addAuthor(author);
        if (description) pub.setDescription(description);
        feed.addPublication(pub);
    }

    sendFeed(req, res, feed);
});

router.get('/series/:id', async (req, res) => {
    const seriesId = String(req.params.id ?? '');
    if (!seriesId) return res.status(400).json({ error: 'Series ID is required' });
    const series = await findVisibleSeries((req as any).user, seriesId);
    if (!series) return res.status(404).json({ error: 'Series not found' });

    const id = series.getDataValue('id');
    const books = await db.Books.findAll({
        where: { series_id: id },
        order: BOOK_ORDER,
    });

    const feed = new Feed(series.getDataValue('display_title') || series.getDataValue('title'))
        .addSelfLink(`/opds/v2/series/${id}`, OPDS_JSON)
        .addLink({ href: '/opds/v2', title: 'Home', rel: 'start', type: OPDS_JSON })
        .addLink({
            href: '/opds/v2/series',
            title: 'All Series',
            rel: 'up',
            type: OPDS_JSON,
        })
        .setNumberOfItems(books.length);

    const seriesTitle = series.getDataValue('display_title') || series.getDataValue('title');

    for (const book of books) {
        const bookId = book.getDataValue('id');
        const mime = MIME_MAP[book.getDataValue('format')] || 'application/octet-stream';
        const pub = new Publication(
            `urn:inkami:book:${bookId}`,
            book.getDataValue('title') || formatBookLabel(book.get({ plain: true }))
        )
            .setType('https://schema.org/ComicIssue')
            .setModified(new Date(book.getDataValue('updated_at')).toISOString())
            .setSeries(seriesTitle)
            .addAcquisition(`/api/v1/books/${bookId}/download`, mime, 'acquisition')
            .addImage(bookImageUrl(bookId, '0'), 'image/jpeg');

        const author = series.getDataValue('author');
        if (author) pub.addAuthor(author);
        const totalPages = book.getDataValue('total_pages');
        if (totalPages) {
            pub.setNumberOfPages(totalPages);
            // OPDS Page Streaming Extension
            pub.addLink({
                href: bookImageUrl(bookId, '{pageNumber}'),
                type: 'image/jpeg',
                rel: 'http://vaemendis.net/opds-pse/stream',
                templated: true,
                properties: { 'pse:count': totalPages },
            } as any);
        }
        feed.addPublication(pub);
    }

    sendFeed(req, res, feed);
});

export default router;
