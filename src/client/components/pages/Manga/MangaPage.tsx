import { Link, useParams } from "react-router";
import Header from "../../layout/Header";
import { useQuery } from "@tanstack/react-query";
import { MangaAttributes } from "../../../../common/interfaces/MangaAttributes";
import { getCoverURL } from "../../../util/coverImage";
import { BookMarked, Brush, NotebookPen } from "lucide-react";
import ChaptersDisplay from "./ChaptersDisplay";
import { ChapterAttributes } from "../../../../common/interfaces/ChapterAttributes";
import MangaDetailsDisplay from "./MangaDetailsDisplay";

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
    } = useQuery<ChapterAttributes[]>({
        queryKey: ["mangaChapters", mangaid],
        queryFn: async () => {
            const res = await fetch("/api/mangas/" + mangaid + "/chapters");
            if (res.status === 404) return null;
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    console.log("Manga data:", mangaData);

    return (
        <>
            <Header />
            <main>
                {mangaDataLoading && <p>Loading...</p>}
                {mangaDataError && <p>Error: {mangaDataError.message}</p>}
                {mangaData && !mangaDataLoading && !mangaDataError && (
                    <>
                        <MangaDetailsDisplay manga={mangaData} />
                        <div className="w-full h-0.5 my-9 bg-border rounded" />
                        {mangaChapters && (
                            <ChaptersDisplay chapters={mangaChapters || []} />
                        )}
                    </>
                )}
            </main>
        </>
    );
};

export default MangaPage;
