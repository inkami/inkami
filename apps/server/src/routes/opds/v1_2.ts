import express from 'express';
import { db } from '../../db/initDatabase.js';
import { Entry, Feed } from 'opds-ts/v1.2';
import { findVisibleSeries, visibleSeriesWhere } from '../../services/access.js';
import { fetchServerSettings } from '../../services/settings.js';
import { BOOK_ORDER } from '../../services/bookOrder.js';
import { formatBookLabel } from '@inkami/shared/bookLabel';

const router = express.Router();

const getFullImageUrl = (baseUrl: string, bookId: string, pageNumber: string = '{pageNumber}') => {
    return `${baseUrl}/api/v1/books/${bookId}/images/${pageNumber}?format=jpeg`;
};

router.get('/', async (req, res) => {
    const seriesList = await db.Series.findAll({
        order: [['title', 'ASC']],
        where: await visibleSeriesWhere((req as any).user),
    });

    const opdsBaseUrl = `${req.protocol}://${req.get('host')}/opds/v1.2`;
    const inkamiBaseUrl = `${req.protocol}://${req.get('host')}`;

    const feed = new Feed('series', 'Series Catalog')
        .setUpdated(new Date().toISOString())
        .setAuthor((await fetchServerSettings()).serverName)
        .setKind('navigation')
        .setLang('en')
        .addSelfLink('/')
        .addNavigationLink('start', '/');

    const entries = seriesList.map((series) => {
        const id = series.getDataValue('id');
        const coverUrl = `${inkamiBaseUrl}/api/v1/series/${id}/cover?format=jpeg`;
        return new Entry(
            `series:${id}`,
            series.getDataValue('display_title') || series.getDataValue('title')
        )
            .setUpdated(new Date(series.getDataValue('updated_at')).toISOString())
            .setAuthor(series.getDataValue('author') || 'Unknown Author')
            .setSummary(series.getDataValue('description') || '')
            .addImage(coverUrl, 'image/jpeg')
            .addThumbnail(coverUrl, 'image/jpeg')
            .addSubsection(`${opdsBaseUrl}/series/${id}`, 'acquisition');
    });

    feed.addEntries(entries);

    res.type('application/atom+xml;profile=opds-catalog;kind=navigation').send(
        feed.toXml({ baseUrl: opdsBaseUrl })
    );
});

router.get('/series/:id', async (req, res) => {
    const seriesId = req.params.id;
    if (!seriesId) return res.status(400).send('Series ID is required');
    const series = await findVisibleSeries((req as any).user, String(seriesId));
    if (!series) return res.status(404).send('Series not found');

    const books = await db.Books.findAll({
        where: { series_id: series.getDataValue('id') },
        order: BOOK_ORDER,
    });

    const mimeMap: Record<string, string> = {
        cbz: 'application/x-cbz',
        folder: 'application/zip',
    };

    const opdsBaseUrl = `${req.protocol}://${req.get('host')}/opds/v1.2`;
    const inkamiBaseUrl = `${req.protocol}://${req.get('host')}`;

    const id = series.getDataValue('id');

    const feed = new Feed(
        `series:${id}`,
        series.getDataValue('display_title') || series.getDataValue('title')
    )
        .setUpdated(new Date().toISOString())
        .setAuthor((await fetchServerSettings()).serverName)
        .setKind('acquisition')
        .setLang('en')
        .addSelfLink(`/series/${id}`)
        .addNavigationLink('start', `/series/${id}`);

    const entries = books.map((book) => {
        const fileType = book.getDataValue('format');
        const fileMime = mimeMap[fileType] || 'application/octet-stream';
        const downloadUrl = `${inkamiBaseUrl}/api/v1/books/${book.getDataValue('id')}/download`;

        return new Entry(
            `book:${book.getDataValue('id')}`,
            book.getDataValue('title') || formatBookLabel(book.get({ plain: true }))
        )
            .setUpdated(new Date(book.getDataValue('updated_at')).toISOString())
            .addImage(getFullImageUrl(inkamiBaseUrl, book.getDataValue('id'), '0'), 'image/jpeg')
            .addThumbnail(
                getFullImageUrl(inkamiBaseUrl, book.getDataValue('id'), '0'),
                'image/jpeg'
            )
            .addAcquisition(downloadUrl, fileMime, 'open-access')
            .addPageStream(
                getFullImageUrl(inkamiBaseUrl, book.getDataValue('id')),
                'image/jpeg',
                book.getDataValue('total_pages')
            )
            .setContent({
                type: fileMime,
                value: downloadUrl,
            });
    });

    feed.addEntries(entries);

    res.type('application/atom+xml;profile=opds-catalog;kind=navigation').send(
        feed.toXml({ baseUrl: opdsBaseUrl })
    );
});

export default router;
