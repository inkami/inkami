import { Link, useParams } from "react-router";
import Header from "../../layout/Header";
import { useQuery } from "@tanstack/react-query";
import { MangaAttributes } from "../../../../common/interfaces/MangaAttributes";
import { getCoverURL } from "../../../util/coverImage";
import { BookMarked, Brush, NotebookPen } from "lucide-react";

const MangaPage = () => {
    const { mangaid } = useParams<{ mangaid: string }>();
    if (!mangaid) return <p>Error: Manga ID is required.</p>;

    const {
        data: mangaData,
        isLoading: mangaDataLoading,
        error: mangaDataError,
    } = useQuery<MangaAttributes>({
        queryKey: ["manga", mangaid],
        queryFn: async () => {
            const res = await fetch("/api/mangas/" + mangaid);
            if (res.status === 404) return null;
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    const {
        data: mangaChapters,
        isLoading: mangaChaptersLoading,
        error: mangaChaptersError,
    } = useQuery<MangaAttributes>({
        queryKey: ["mangaChapters", mangaid],
        queryFn: async () => {
            const res = await fetch("/api/mangas/" + mangaid + "/chapters");
            if (res.status === 404) return null;
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    const warningTags = ["suggestive"];
    const alertTags = [
        "pornographic",
        "explicit",
        "hentai",
        "doujinshi",
        "ecchi",
        "nsfw",
        "gore",
    ];

    console.log("Manga data:", mangaData);

    return (
        <>
            <Header />
            <main>
                {mangaDataLoading && <p>Loading...</p>}
                {mangaDataError && <p>Error: {mangaDataError.message}</p>}
                {mangaData && !mangaDataLoading && !mangaDataError && (
                    <div className="w-full flex gap-6">
                        <img
                            src={getCoverURL(mangaid, mangaData.cover)}
                            alt={mangaData.title + " cover image"}
                            className="aspect-2/3 w-50 object-cover rounded-md"
                        />
                        <div>
                            <h1 className="text-4xl mb-3 font-semibold">
                                {mangaData.display_title || mangaData.title}
                            </h1>
                            <div className="flex flex-wrap gap-1.5 mb-3">
                                {mangaData.tags &&
                                    mangaData.tags
                                        .split(",")
                                        .map((tag, index) => (
                                            <span
                                                className={
                                                    warningTags.includes(
                                                        tag.toLowerCase()
                                                    )
                                                        ? "badge bg-orange-400"
                                                        : alertTags.includes(
                                                              tag.toLowerCase()
                                                          )
                                                        ? "badge-destructive"
                                                        : "badge-secondary"
                                                }
                                                key={index}
                                            >
                                                {tag.trim().toUpperCase()}
                                            </span>
                                        ))}
                            </div>
                            {mangaData.description && (
                                <p className="text-muted-foreground line-clamp-2">
                                    {mangaData.description}
                                </p>
                            )}
                            {mangaData.author && (
                                <div
                                    className="flex items-center gap-2 mt-3"
                                    title="Author"
                                >
                                    <NotebookPen className="h-4 w-4" />
                                    <span>{mangaData.author}</span>
                                </div>
                            )}
                            {mangaData.artist && (
                                <div
                                    className="flex items-center gap-2 mt-3"
                                    title="Artist"
                                >
                                    <Brush className="h-4 w-4" />
                                    <span>{mangaData.artist}</span>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>
        </>
    );
};

export default MangaPage;
