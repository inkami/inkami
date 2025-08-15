import express, { Request } from "express";
import { create } from "xmlbuilder2";
import { Chapters, Mangas } from "../../db/index.js";

const router = express.Router();

function buildOpdsFeed({
    req,
    id,
    title,
    updated,
    entries,
    kind = "navigation",
}: {
    req: express.Request;
    id: string;
    title: string;
    updated: string;
    entries: {
        id: string;
        title: string;
        updated: string;
        author?: string;
        summary?: string;
        cover?: string | null;
        links?: {
            rel: string;
            href: string;
            type?: string;
        }[];
    }[];
    kind?: "navigation" | "acquisition";
}) {
    const baseUrl = `${req.protocol}://${req.get("host")}`;

    const doc = create({ version: "1.0", encoding: "utf-8" })
        .ele("feed", {
            xmlns: "http://www.w3.org/2005/Atom",
            "xmlns:opds": "http://opds-spec.org/2010/catalog",
            "xmlns:dcterms": "http://purl.org/dc/terms/",
            "xml:lang": "en",
        })
        .ele("id")
        .txt(id)
        .up()
        .ele("title")
        .txt(title)
        .up()
        .ele("updated")
        .txt(updated)
        .up()
        .ele("author")
        .ele("name")
        .txt("Inkami")
        .up()
        .up()
        // self link
        .ele("link", {
            rel: "self",
            href: `${baseUrl}${req.originalUrl}`,
            type: `application/atom+xml;profile=opds-catalog;kind=${kind}`,
        })
        .up()
        // start link
        .ele("link", {
            rel: "start",
            href: `${baseUrl}/opds`,
            type: "application/atom+xml;profile=opds-catalog;kind=navigation",
        })
        .up();

    for (const e of entries) {
        const entry = doc.ele("entry");
        entry.ele("id").txt(e.id).up();
        entry.ele("title").txt(e.title).up();
        entry.ele("updated").txt(e.updated).up();

        if (e.author) entry.ele("author").ele("name").txt(e.author).up().up();
        if (e.summary)
            entry.ele("summary", { type: "text" }).txt(e.summary).up();

        if (e.cover) {
            const coverUrl = e.cover.startsWith("http")
                ? e.cover
                : `${baseUrl}${e.cover.startsWith("/") ? "" : "/"}${e.cover}`;
            entry
                .ele("link", {
                    rel: "http://opds-spec.org/image",
                    type: "image/jpeg",
                    href: coverUrl,
                })
                .up()
                .ele("link", {
                    rel: "http://opds-spec.org/image/thumbnail",
                    type: "image/jpeg",
                    href: coverUrl,
                })
                .up();
        }

        for (const link of e.links || []) {
            const absHref = link.href.startsWith("http")
                ? link.href
                : `${baseUrl}${link.href.startsWith("/") ? "" : "/"}${
                      link.href
                  }`;
            entry.ele("link", { ...link, href: absHref }).up();
        }

        entry.up();
    }

    return doc.end({ prettyPrint: true });
}

const getCoverURL = (req: Request, mangaId: string, cover?: string | null) => {
    if (!cover)
        return `${req.protocol}://${req.get(
            "host"
        )}/api/mangas/${mangaId}/fallbackcover`;
    if (cover.startsWith("http")) return cover;
    return `${req.protocol}://${req.get("host")}/data/${cover}`;
};

const getFullFileUrl = (req: Request, filePath: string) => {
    if (filePath.startsWith("http")) return filePath;
    return `${req.protocol}://${req.get("host")}/data${
        filePath.startsWith("/") ? "" : "/"
    }${filePath}`;
};

const getFullImageUrl = (
    req: Request,
    chapterId: string,
    pageNumber: string = "{pageNumber}"
) => {
    return `${req.protocol}://${req.get(
        "host"
    )}/api/chapters/${chapterId}/images/${pageNumber}?format=jpeg`;
};

const getFullMangaOpdsUrl = (req: Request, mangaId: string) => {
    return `${req.protocol}://${req.get("host")}/opds/v1.2/manga/${mangaId}`;
};

router.get("/", async (req, res) => {
    const mangas = await Mangas.findAll({ order: [["title", "ASC"]] });

    const entries = mangas.map((manga) => {
        const id = manga.getDataValue("id");
        return {
            id: `manga:${id}`,
            title:
                manga.getDataValue("display_title") ||
                manga.getDataValue("title"),
            updated: new Date(manga.getDataValue("updated_at")).toISOString(),
            author: manga.getDataValue("author") || "Unknown Author",
            summary: manga.getDataValue("description") || "",
            cover: getCoverURL(req, id, manga.getDataValue("cover")),
            links: [
                {
                    rel: "subsection",
                    href: getFullMangaOpdsUrl(req, id),
                    type: "application/atom+xml;profile=opds-catalog;kind=navigation",
                },
            ],
        };
    });

    const xml = buildOpdsFeed({
        req,
        id: "mangas",
        title: "Manga Catalog",
        updated: new Date().toISOString(),
        entries,
        kind: "navigation",
    });

    res.type("application/atom+xml;profile=opds-catalog;kind=navigation").send(
        xml
    );
});

router.get("/manga/:id", async (req, res) => {
    const mangaId = req.params.id;
    if (!mangaId) return res.status(400).send("Manga ID is required");
    const manga = await Mangas.findByPk(req.params.id);
    if (!manga) return res.status(404).send("Manga not found");

    const chapters = await Chapters.findAll({
        where: { manga_id: manga.getDataValue("id") },
        order: [["chapter_number", "ASC"]],
    });

    const mimeMap: Record<string, string> = {
        cbz: "application/x-cbz",
        cbr: "application/x-cbr",
        folder: "application/octet-stream",
    };

    const entries = chapters.map((ch) => {
        const filePath = ch.getDataValue("file_path");
        return {
            id: `chapter:${ch.getDataValue("id")}`,
            title: `Ch.${ch.getDataValue("chapter_number")}${
                ch.getDataValue("title") ? ` - ${ch.getDataValue("title")}` : ""
            }`,
            updated: new Date(ch.getDataValue("updated_at")).toISOString(),
            links: [
                {
                    type: "image/jpeg",
                    rel: "http://opds-spec.org/image/thumbnail",
                    href: getFullImageUrl(req, ch.getDataValue("id"), "0"),
                },
                {
                    type: "image/jpeg",
                    rel: "http://opds-spec.org/image",
                    href: getFullImageUrl(req, ch.getDataValue("id"), "0"),
                },
                {
                    rel: "http://opds-spec.org/acquisition/open-access",
                    type:
                        mimeMap[ch.getDataValue("type")] ||
                        "application/octet-stream",
                    href: getFullFileUrl(req, filePath),
                },
                {
                    "xmlns:pse": "http://vaemendis.net/opds-pse/ns",
                    rel: "http://vaemendis.net/opds-pse/stream",
                    type: "image/jpeg",
                    href: getFullImageUrl(req, ch.getDataValue("id")),
                    "pse:count": ch.getDataValue("total_pages").toString(),
                },
            ],
            content: {
                type:
                    mimeMap[ch.getDataValue("type")] ||
                    "application/octet-stream",
                value: getFullFileUrl(req, filePath),
            },
        };
    });

    const xml = buildOpdsFeed({
        req,
        id: `manga:${manga.getDataValue("id")}`,
        title:
            manga.getDataValue("display_title") || manga.getDataValue("title"),
        updated: new Date().toISOString(),
        entries,
        kind: "navigation",
    });

    res.type("application/atom+xml;profile=opds-catalog;kind=navigation").send(
        xml
    );
});

export default router;
