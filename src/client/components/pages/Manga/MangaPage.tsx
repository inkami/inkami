import { useParams } from "react-router";
import Header from "../../layout/Header";
import { useQuery } from "@tanstack/react-query";
import { MangaWithChapterCount } from "../../../../common/interfaces/MangaAttributes";
import ChaptersDisplay from "./ChaptersDisplay";
import { ChapterAttributes } from "../../../../common/interfaces/ChapterAttributes";
import MangaDetailsDisplay from "./MangaDetailsDisplay";
import { useState } from "react";

const MangaPage = () => {
    const { mangaid } = useParams<{ mangaid: string }>();
    if (!mangaid) return <p>Error: Manga ID is required.</p>;

    const {
        data: mangaData,
        isLoading: mangaDataLoading,
        error: mangaDataError,
    } = useQuery<MangaWithChapterCount>({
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

    const [groupVolumes, setGroupVolumes] = useState(
        localStorage.getItem("groupVolumes." + mangaid) === "true"
    );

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
                        <div className="flex items-center gap-3">
                            <div className="grow h-0.5 my-9 bg-border rounded" />
                            <label className="label flex gap-3">
                                <input
                                    type="checkbox"
                                    name="switch"
                                    role="switch"
                                    className="input"
                                    checked={groupVolumes}
                                    onChange={(e) => {
                                        setGroupVolumes(e.target.checked);
                                        localStorage.setItem(
                                            "groupVolumes." + mangaid,
                                            e.target.checked.toString()
                                        );
                                    }}
                                />
                                Group Volumes
                            </label>
                        </div>
                        {mangaChapters && (
                            <ChaptersDisplay
                                chapters={mangaChapters || []}
                                groupVolumes={groupVolumes}
                            />
                        )}
                    </>
                )}
            </main>
        </>
    );
};

export default MangaPage;
