import express from 'express';
import { db } from '../../db/initDatabase.js';
import { Entry, Feed } from 'opds-ts/v1.2';
import { findVisibleManga, visibleMangaWhere } from '../../services/access.js';
import { fetchServerSettings } from '../../services/settings.js';
import { BOOK_ORDER } from '../../services/bookOrder.js';
import { formatBookLabel } from '@inkami/shared/bookLabel';

const router = express.Router();

const getFullImageUrl = (baseUrl: string, bookId: string, pageNumber: string = '{pageNumber}') => {
    return `${baseUrl}/api/v1/books/${bookId}/images/${pageNumber}?format=jpeg`;
};

router.get('/', async (req, res) => {
    const mangas = await db.Mangas.findAll({
        order: [['title', 'ASC']],
        where: await visibleMangaWhere((req as any).user),
    });

    const opdsBaseUrl = `${req.protocol}://${req.get('host')}/opds/v1.2`;
    const inkamiBaseUrl = `${req.protocol}://${req.get('host')}`;

    const feed = new Feed('mangas', 'Manga Catalog')
        .setUpdated(new Date().toISOString())
        .setAuthor((await fetchServerSettings()).serverName)
        .setKind('navigation')
        .setLang('en')
        .addSelfLink('/')
        .addNavigationLink('start', '/');

    const entries = mangas.map((manga) => {
        const id = manga.getDataValue('id');
        const coverUrl = `${inkamiBaseUrl}/api/v1/mangas/${id}/cover?format=jpeg`;
        return new Entry(
            `manga:${id}`,
            manga.getDataValue('display_title') || manga.getDataValue('title')
        )
            .setUpdated(new Date(manga.getDataValue('updated_at')).toISOString())
            .setAuthor(manga.getDataValue('author') || 'Unknown Author')
            .setSummary(manga.getDataValue('description') || '')
            .addImage(coverUrl, 'image/jpeg')
            .addThumbnail(coverUrl, 'image/jpeg')
            .addSubsection(`${opdsBaseUrl}/manga/${id}`, 'acquisition');
    });

    feed.addEntries(entries);

    res.type('application/atom+xml;profile=opds-catalog;kind=navigation').send(
        feed.toXml({ baseUrl: opdsBaseUrl })
    );
});

router.get('/manga/:id', async (req, res) => {
    const mangaId = req.params.id;
    if (!mangaId) return res.status(400).send('Manga ID is required');
    const manga = await findVisibleManga((req as any).user, String(mangaId));
    if (!manga) return res.status(404).send('Manga not found');

    const books = await db.Books.findAll({
        where: { manga_id: manga.getDataValue('id') },
        order: BOOK_ORDER,
    });

    const mimeMap: Record<string, string> = {
        cbz: 'application/x-cbz',
        folder: 'application/zip',
    };

    const opdsBaseUrl = `${req.protocol}://${req.get('host')}/opds/v1.2`;
    const inkamiBaseUrl = `${req.protocol}://${req.get('host')}`;

    const id = manga.getDataValue('id');

    const feed = new Feed(
        `manga:${id}`,
        manga.getDataValue('display_title') || manga.getDataValue('title')
    )
        .setUpdated(new Date().toISOString())
        .setAuthor((await fetchServerSettings()).serverName)
        .setKind('acquisition')
        .setLang('en')
        .addSelfLink(`/manga/${id}`)
        .addNavigationLink('start', `/manga/${id}`);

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
