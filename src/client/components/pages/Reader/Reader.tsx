import { useEffect, useState, FC, useRef } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ReaderData } from "../../../../common/interfaces/ReaderData";
import {
    ArrowBigLeft,
    ArrowBigLeftDash,
    ArrowBigRight,
    ArrowBigRightDash,
    ArrowLeft,
    Maximize,
    Minimize,
} from "lucide-react";
import Page from "../Page";

interface MangaPage {
    page: number;
    url: string;
}

const Reader: FC = () => {
    const { chapterid } = useParams<{ chapterid: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const mainRef = useRef<HTMLElement>(null);
    const queryClient = useQueryClient();

    const searchParams = new URLSearchParams(location.search);
    const startPageParam = searchParams.get("startPage");
    const initialPage = startPageParam
        ? Math.max(Number(startPageParam) - 1, 0)
        : 0;

    const SAVE_INTERVAL = 5_000; // save every 5 seconds
    const lastSentPageRef = useRef<number>(initialPage);
    const pendingPageRef = useRef<number | null>(null);
    const [currentPage, setCurrentPage] = useState<number>(initialPage);
    const [visiblePages, setVisiblePages] = useState<MangaPage[]>([]);
    const [showMenu, setShowMenu] = useState<boolean>(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [cursorVisible, setCursorVisible] = useState(true);

    const { data, isLoading, error } = useQuery<ReaderData>({
        queryKey: ["readerdata", chapterid],
        queryFn: async () => {
            const res = await fetch(
                "/api/chapters/" + chapterid + "/readerdata",
                {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    credentials: "include",
                }
            );
            if (res.status === 404) return null;
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    const PAGE_BUFFER = 3;

    // Update reading state (what chapter a user has read last)
    // This is NOT the same as the current page in the reader
    useEffect(() => {
        if (!data) return;
        const updateReadingState = async () => {
            try {
                console.log(
                    `Updating reading state: ${data.manga.id}, Chapter: ${data.chapter.id}`
                );
                await fetch("/api/reading/readingState", {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        mangaId: data.manga.id,
                        lastReadChapterId: data.chapter.id,
                    }),
                });
                console.log(
                    `Reading state updated: ${data.manga.id}, Chapter: ${data.chapter.id}`
                );
            } catch (err) {
                console.error("Failed to update reading state:", err);
            }
        };
        updateReadingState();

        queryClient.invalidateQueries({
            queryKey: ["continueReading"],
        });
    }, [data]);

    // Delete reading state when reaching the last page and update current page
    useEffect(() => {
        if (!data) return;

        if (currentPage === data.chapter.total_pages - 1) {
            const deleteReadingState = async () => {
                try {
                    await fetch(`/api/reading/readingState/${data.manga.id}`, {
                        method: "DELETE",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        credentials: "include",
                    });
                    console.log("Reading state cleared.");
                } catch (err) {
                    console.error("Failed to delete reading state:", err);
                }
            };
            deleteReadingState();
        }
    }, [currentPage, data]);

    useEffect(() => {
        if (!data) return;

        const interval = setInterval(() => {
            if (
                pendingPageRef.current !== null &&
                pendingPageRef.current !== lastSentPageRef.current
            ) {
                const pageToSend = pendingPageRef.current;
                fetch(`/api/reading/chapterProgress`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({
                        chapterId: data.chapter.id,
                        currentPage: pageToSend + 1,
                    }),
                })
                    .then(() => {
                        lastSentPageRef.current = pageToSend;
                        pendingPageRef.current = null;
                        console.log(
                            `Chapter progress updated: ${
                                data.chapter.id
                            }, Page: ${pageToSend + 1}`
                        );
                    })
                    .catch((err) =>
                        console.error("Failed to update chapter progress:", err)
                    );
            }
        }, SAVE_INTERVAL);

        return () => clearInterval(interval);
    }, [data]);

    useEffect(() => {
        if (currentPage !== lastSentPageRef.current) {
            pendingPageRef.current = currentPage;
        }
    }, [currentPage]);

    // Update reading state on page leave using beacon
    useEffect(() => {
        if (!data) return;

        const handleBeforeUnload = () => {
            const pageToSend =
                pendingPageRef.current ?? lastSentPageRef.current;

            if (currentPage === data.chapter.total_pages - 1) {
                navigator.sendBeacon(
                    `/api/reading/readingState/${data.manga.id}`,
                    null
                );
            } else {
                const body = JSON.stringify({
                    chapterId: data.chapter.id,
                    currentPage: pageToSend + 1,
                });
                const blob = new Blob([body], { type: "application/json" });
                navigator.sendBeacon(`/api/reading/chapterProgress`, blob);
            }
        };

        window.addEventListener("beforeunload", handleBeforeUnload);
        return () =>
            window.removeEventListener("beforeunload", handleBeforeUnload);
    }, [data, currentPage]);

    // Update visible pages based on current page and chapter data
    useEffect(() => {
        if (!data) return;

        const start = Math.max(currentPage - PAGE_BUFFER, 0);
        const end = Math.min(
            currentPage + PAGE_BUFFER,
            data.chapter.total_pages - 1
        );

        const newVisiblePages = [];
        for (let i = start; i <= end; i++) {
            newVisiblePages.push({
                page: i,
                url: `/api/chapters/${chapterid}/images/${i}`,
            });
        }

        setVisiblePages(newVisiblePages);
    }, [currentPage, data, chapterid]);

    let lastEscTime = 0;
    const ESC_THRESHOLD = 400;

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            switch (e.key) {
                case "ArrowRight":
                case "d":
                    goPrev();
                    break;
                case "ArrowLeft":
                case "a":
                    goNext();
                    break;
                case "Home":
                    goToStart();
                    break;
                case "End":
                    goToEnd();
                    break;
                case "Escape":
                    const now = Date.now();
                    if (now - lastEscTime < ESC_THRESHOLD) {
                        if (!data) return;
                        navigate(`/manga/${data.manga.id}`);
                    } else {
                        setShowMenu((prev) => !prev);
                        lastEscTime = now;
                    }
                case "f":
                    toggleFullscreen();
                    break;
                default:
                    return;
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [data]);

    const goPrev = () => {
        setCurrentPage((prev) => (prev > 0 ? prev - 1 : 0));
    };

    const goToStart = () => {
        setCurrentPage(0);
    };

    const goNext = () => {
        if (!data) return;
        setCurrentPage((prev) =>
            prev < data.chapter.total_pages - 1
                ? prev + 1
                : data.chapter.total_pages - 1
        );
    };

    const goToEnd = () => {
        if (!data) return;
        setCurrentPage(data.chapter.total_pages - 1);
    };

    useEffect(() => {
        let touchStartX = 0;
        let touchEndX = 0;
        const minSwipeDistance = 50;

        const handleTouchStart = (e: TouchEvent) => {
            touchStartX = e.changedTouches[0].screenX;
        };

        const handleTouchEnd = (e: TouchEvent) => {
            touchEndX = e.changedTouches[0].screenX;
            handleSwipe();
        };

        const handleSwipe = () => {
            const distance = touchEndX - touchStartX;
            if (Math.abs(distance) < minSwipeDistance) return;

            if (distance > 0) goNext();
            else goPrev();
        };

        const mainEl = mainRef.current;
        if (mainEl) {
            mainEl.addEventListener("touchstart", handleTouchStart, {
                passive: true,
            });
            mainEl.addEventListener("touchend", handleTouchEnd, {
                passive: true,
            });
        }

        return () => {
            if (mainEl) {
                mainEl.removeEventListener("touchstart", handleTouchStart);
                mainEl.removeEventListener("touchend", handleTouchEnd);
            }
        };
    }, [goNext, goPrev]);

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };

        document.addEventListener("fullscreenchange", handleFullscreenChange);
        return () => {
            document.removeEventListener(
                "fullscreenchange",
                handleFullscreenChange
            );
        };
    }, []);

    useEffect(() => {
        let timeoutId: number;

        const handleMouseMove = () => {
            setCursorVisible(true);
            clearTimeout(timeoutId);
            timeoutId = window.setTimeout(() => {
                setCursorVisible(false);
            }, 2_000);
        };

        window.addEventListener("mousemove", handleMouseMove);

        return () => {
            clearTimeout(timeoutId);
            window.removeEventListener("mousemove", handleMouseMove);
        };
    }, []);

    if (!chapterid) return <p>Error: Chapter ID is required.</p>;
    if (isLoading) return <p>Loading...</p>;
    if (error) return <p>Error: {error?.message}</p>;
    if (!data) return <p>Error: Chapter or Manga data not found.</p>;

    const toggleFullscreen = () => {
        if (!mainRef.current) return;

        if (!document.fullscreenElement) {
            mainRef.current.requestFullscreen().catch((err) => {
                console.error("Failed to enter fullscreen:", err);
            });
        } else {
            document.exitFullscreen().catch((err) => {
                console.error("Failed to exit fullscreen:", err);
            });
        }
    };

    return (
        <Page
            title={`${data.manga.title} - ${
                data.chapter.volume_number
                    ? "Vol. " + data.chapter.volume_number + " "
                    : ""
            }Ch. ${data.chapter.chapter_number}`}
        >
            <main
                ref={mainRef}
                style={{ touchAction: "none" }}
                className={`absolute top-0 left-0 w-full h-full flex items-center justify-center overflow-hidden ${
                    cursorVisible ? "" : "cursor-none"
                }`}
            >
                <button
                    className={`fixed left-0 h-full w-1/4 top-0 z-20 ${
                        cursorVisible ? "" : "cursor-none"
                    }`}
                    onClick={goNext}
                />
                <button
                    className={`fixed right-0 h-full w-1/4 top-0 z-20 ${
                        cursorVisible ? "" : "cursor-none"
                    }`}
                    onClick={goPrev}
                />
                <button
                    className={`fixed left-0 top-0 h-full w-full z-15 ${
                        cursorVisible ? "" : "cursor-none"
                    }`}
                    onClick={() => setShowMenu(!showMenu)}
                />

                {/* Menu */}
                {showMenu && (
                    <>
                        <div className="fixed top-0 left-0 w-full p-4 z-25 bg-secondary flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <Link to={`/manga/${data.manga.id}`}>
                                    <ArrowLeft />
                                </Link>
                                <h1>
                                    {data.manga.title} -{" "}
                                    {data.chapter.volume_number
                                        ? "Vol. " +
                                          data.chapter.volume_number +
                                          " "
                                        : " "}
                                    {"Ch. " + data.chapter.chapter_number}
                                </h1>
                            </div>
                            <div className="hidden md:flex items-center gap-3">
                                <button onClick={toggleFullscreen}>
                                    {isFullscreen ? <Minimize /> : <Maximize />}
                                </button>
                            </div>
                        </div>
                        <div className="fixed bottom-0 left-0 w-full px-4 py-2 z-25 bg-secondary flex items-center justify-center gap-5 md:gap-7">
                            <button
                                title="Skip to End"
                                onClick={goToEnd}
                                className="md:mr-7 btn-ghost"
                            >
                                <ArrowBigLeftDash />
                                <span className="hidden md:inline">
                                    Go to End
                                </span>
                            </button>
                            <button
                                title="Next Page"
                                onClick={goNext}
                                className="btn-ghost"
                            >
                                <ArrowBigLeft />
                                <span className="hidden md:inline">Next</span>
                            </button>
                            <span>
                                Page {currentPage + 1} of{" "}
                                {data.chapter.total_pages}
                            </span>
                            <button
                                title="Previous Page"
                                onClick={goPrev}
                                className="btn-ghost"
                            >
                                <span className="hidden md:inline">
                                    Previous
                                </span>
                                <ArrowBigRight />
                            </button>
                            <button
                                title="Skip to Beginning"
                                onClick={goToStart}
                                className="md:ml-7 btn-ghost"
                            >
                                <span className="hidden md:inline">
                                    Skip to Beginning
                                </span>
                                <ArrowBigRightDash />
                            </button>
                        </div>
                    </>
                )}

                {/* Pages */}
                {visiblePages.map((page) => (
                    <img
                        key={page.page}
                        src={page.url}
                        alt={`Page ${page.page + 1}`}
                        loading="lazy"
                        className={
                            `absolute max-h-full max-w-full object-contain transition-opacity duration-200 ` +
                            (page.page === currentPage
                                ? "opacity-100"
                                : "opacity-0 pointer-events-none")
                        }
                    />
                ))}
            </main>
        </Page>
    );
};

export default Reader;
