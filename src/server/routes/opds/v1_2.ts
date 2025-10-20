import express from 'express';
import { db } from '../../db/initDatabase.js';
import { Entry, Feed } from 'opds-ts/v1.2';
import { getAllowedRatings } from '../../util/allowedRatings.js';
import { Op } from 'sequelize';

const router = express.Router();

const getFullImageUrl = (
    baseUrl: string,
    chapterId: string,
    pageNumber: string = '{pageNumber}'
) => {
    return `${baseUrl}/api/v1/chapters/${chapterId}/images/${pageNumber}?format=jpeg`;
};

router.get('/', async (req, res) => {
    const allowedRatings = getAllowedRatings(
        (req as any).user.max_content_rating,
        (req as any).user.role === 'admin'
    );
    const mangas = await db.Mangas.findAll({
        order: [['title', 'ASC']],
        where: {
            [Op.or]: [{ content_rating: { [Op.in]: allowedRatings } }, { content_rating: null }],
        },
    });

    const opdsBaseUrl = `${req.protocol}://${req.get('host')}/opds/v1.2`;
    const inkamiBaseUrl = `${req.protocol}://${req.get('host')}`;

    const feed = new Feed('mangas', 'Manga Catalog')
        .setUpdated(new Date().toISOString())
        .setAuthor('Inkami')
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
    const manga = await db.Mangas.findByPk(req.params.id);
    if (!manga) return res.status(404).send('Manga not found');

    const allowedRatings = getAllowedRatings(
        (req as any).user.max_content_rating,
        (req as any).user.role === 'admin'
    );
    const mangaRating = manga.getDataValue('content_rating') || 'safe';
    if (!allowedRatings.includes(mangaRating)) {
        return res.status(403).json({ error: 'You do not have permission to access this chapter' });
    }

    const chapters = await db.Chapters.findAll({
        where: { manga_id: manga.getDataValue('id') },
        order: [['chapter_number', 'ASC']],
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
        .setAuthor('Inkami')
        .setKind('acquisition')
        .setLang('en')
        .addSelfLink(`/manga/${id}`)
        .addNavigationLink('start', `/manga/${id}`);

    const entries = chapters.map((ch) => {
        const fileType = ch.getDataValue('type');
        const fileMime = mimeMap[fileType] || 'application/octet-stream';
        const downloadUrl = `${inkamiBaseUrl}/api/v1/chapters/${ch.getDataValue('id')}/download`;

        return new Entry(
            `chapter:${ch.getDataValue('id')}`,
            ch.getDataValue('title')
                ? `${ch.getDataValue('title')}`
                : `Ch.${ch.getDataValue('chapter_number')}`
        )
            .setUpdated(new Date(ch.getDataValue('updated_at')).toISOString())
            .addImage(getFullImageUrl(inkamiBaseUrl, ch.getDataValue('id'), '0'), 'image/jpeg')
            .addThumbnail(getFullImageUrl(inkamiBaseUrl, ch.getDataValue('id'), '0'), 'image/jpeg')
            .addAcquisition(downloadUrl, fileMime, 'open-access')
            .addPageStream(
                getFullImageUrl(inkamiBaseUrl, ch.getDataValue('id')),
                'image/jpeg',
                ch.getDataValue('total_pages')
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
