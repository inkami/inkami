import { MangaWithChapterCount } from "../../../../common/interfaces/MangaAttributes";
import Header from "../../layout/Header";
import { useQuery } from "@tanstack/react-query";
import MangasDisplay from "./MangasDisplay";
import { useState } from "react";
import SortPopover from "./SortPopover";
import FilterPopover from "./FilterPopover";

function Main() {
    const { data, isLoading, error } = useQuery<MangaWithChapterCount[]>({
        queryKey: ["mangas"],
        queryFn: async () => {
            const res = await fetch("/api/mangas", {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                },
                credentials: "include",
            });
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    const [status, setStatus] = useState("all");
    const [sortBy, setSortBy] = useState("title");
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

    const displayedMangas =
        data
            ?.filter((manga) => {
                if (status === "all") return true;
                if (status === "completed") return manga.status === "completed";
                if (status === "ongoing") return manga.status === "ongoing";
                if (status === "hiatus") return manga.status === "hiatus";
                if (status === "cancelled") return manga.status === "cancelled";
                return false;
            })
            ?.sort((a, b) => {
                if (sortBy === "title") {
                    return sortOrder === "asc"
                        ? a.title.localeCompare(b.title)
                        : b.title.localeCompare(a.title);
                } else if (sortBy === "chapterCount") {
                    return sortOrder === "asc"
                        ? a.chapterCount - b.chapterCount
                        : b.chapterCount - a.chapterCount;
                } else if (sortBy === "lastUpdated") {
                    const lastBUpdate: Date = new Date(
                        b.updated_at ?? b.created_at ?? new Date(0)
                    );
                    const lastAUpdate: Date = new Date(
                        a.updated_at ?? a.created_at ?? new Date(0)
                    );
                    return sortOrder === "asc"
                        ? lastAUpdate.getTime() - lastBUpdate.getTime()
                        : lastBUpdate.getTime() - lastAUpdate.getTime();
                }
                return 0;
            }) || [];

    return (
        <>
            <Header />
            <main>
                <section>
                    <header className="mb-4 flex justify-between items-center">
                        <h2 className="text-2xl font-bold">Library</h2>

                        <div className="flex items-center gap-2">
                            <FilterPopover
                                filterBy={status}
                                setFilterBy={setStatus}
                            />
                            <SortPopover
                                sortBy={sortBy}
                                setSortBy={setSortBy}
                                sortOrder={sortOrder}
                                setSortOrder={setSortOrder}
                            />
                        </div>
                    </header>
                    {isLoading && !error && (
                        <div className="loading">
                            <h2>Loading mangas...</h2>
                        </div>
                    )}
                    {!isLoading && error && (
                        <div className="error">
                            <h2>Error loading mangas</h2>
                            <p>{(error as Error).message}</p>
                        </div>
                    )}
                    {!isLoading && !error && (!data || data.length === 0) && (
                        <div className="no-mangas">
                            <h2>No mangas found</h2>
                            <p>Please add some mangas to your library.</p>
                        </div>
                    )}
                    {!isLoading && !error && data && data.length > 0 && (
                        <MangasDisplay mangas={displayedMangas} />
                    )}
                </section>
            </main>
        </>
    );
}

export default Main;
