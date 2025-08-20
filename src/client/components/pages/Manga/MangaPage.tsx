import { useParams } from "react-router";
import Header from "../../layout/Header";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MangaWithChapterCount } from "../../../../common/interfaces/MangaAttributes";
import ChaptersDisplay from "./ChaptersDisplay";
import { ChapterAttributesWithProgress } from "../../../../common/interfaces/ChapterAttributes";
import MangaDetailsDisplay, {
    EnhancedReadingState,
} from "./MangaDetailsDisplay";
import { useState } from "react";
import EditMetaDataModal from "./EditMetaDataModal";
import { ReadingStateAttributes } from "../../../../common/interfaces/ReadingStateAttributes";
import { LoadingDisplay } from "../../common/LoadingDisplay";
import { ErrorDisplay } from "../../common/ErrorDisplay";
import Page from "../Page";

const MangaPage = () => {
    const { mangaid } = useParams<{ mangaid: string }>();
    const queryClient = useQueryClient();
    const [showEditMetadataModal, setShowEditMetadataModal] = useState(false);
    const [isRescanLoading, setIsRescanLoading] = useState(false);

    if (!mangaid) return <p>Error: Manga ID is required.</p>;

    const {
        data: mangaData,
        isLoading: mangaDataLoading,
        error: mangaDataError,
    } = useQuery<MangaWithChapterCount>({
        queryKey: ["manga", mangaid],
        queryFn: async () => {
            const res = await fetch("/api/mangas/" + mangaid, {
                headers: {
                    "Content-Type": "application/json",
                },
                credentials: "include",
            });
            if (res.status === 404) return null;
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    const {
        data: mangaChapters,
        isLoading: mangaChaptersLoading,
        error: mangaChaptersError,
    } = useQuery<ChapterAttributesWithProgress[]>({
        queryKey: ["mangaChapters", mangaid],
        queryFn: async () => {
            const res = await fetch("/api/mangas/" + mangaid + "/chapters", {
                headers: {
                    "Content-Type": "application/json",
                },
                credentials: "include",
            });
            if (res.status === 404) return null;
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    const { data: readingState } = useQuery<ReadingStateAttributes>({
        queryKey: ["readingState", mangaid],
        queryFn: async () => {
            const res = await fetch(`/api/reading/readingState/${mangaid}`, {
                headers: { "Content-Type": "application/json" },
                credentials: "include",
            });
            if (res.status === 404) return null;
            if (!res.ok) throw new Error("Failed to fetch reading state");
            return res.json();
        },
    });

    const [groupVolumes, setGroupVolumes] = useState(
        localStorage.getItem("groupVolumes." + mangaid) === "true"
    );

    const enhancedReadingState: EnhancedReadingState | null =
        readingState && mangaChapters
            ? {
                  ...readingState,
                  current_page:
                      mangaChapters.find(
                          (chapter) =>
                              chapter.id === readingState.last_read_chapter_id
                      )?.current_page || 0,
              }
            : null;

    const handleRescan = async () => {
        setIsRescanLoading(true);
        try {
            const res = await fetch(`/api/scans/mangas/${mangaid}`, {
                method: "GET",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
            });

            if (!res.ok) throw new Error("Failed to trigger rescan");

            await queryClient.invalidateQueries({
                queryKey: ["mangaChapters", mangaid],
            });
        } catch (err) {
            console.error(err);
        } finally {
            setIsRescanLoading(false);
        }
    };

    console.log("Manga data:", mangaData);

    return (
        <Page title={mangaData ? mangaData.title : "Loading Manga Details"}>
            <Header />
            <main>
                {mangaDataLoading && (
                    <LoadingDisplay
                        message="Loading manga details..."
                        className="py-9"
                    />
                )}
                {mangaDataError && (
                    <ErrorDisplay error={mangaDataError} className="py-9" />
                )}
                {mangaData && !mangaDataLoading && !mangaDataError && (
                    <>
                        <MangaDetailsDisplay
                            manga={mangaData}
                            readingState={enhancedReadingState || null}
                            showEditMetadataModal={() =>
                                setShowEditMetadataModal(true)
                            }
                            onRescanClick={handleRescan}
                            isRescanLoading={isRescanLoading}
                        />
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
                        <ChaptersDisplay
                            mangaId={mangaid}
                            chapters={mangaChapters || []}
                            isLoading={mangaChaptersLoading}
                            error={mangaChaptersError}
                            groupVolumes={groupVolumes}
                        />
                        <EditMetaDataModal
                            manga={mangaData}
                            isOpen={showEditMetadataModal}
                            onClose={() => setShowEditMetadataModal(false)}
                        />
                    </>
                )}
            </main>
        </Page>
    );
};

export default MangaPage;
