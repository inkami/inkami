import { ButtonHTMLAttributes, FC, forwardRef, useState } from "react";
import { ChapterAttributesWithProgress } from "../../../../common/interfaces/ChapterAttributes";
import { Link } from "react-router";
import {
    BookCheck,
    BookX,
    Download,
    EllipsisVertical,
    Pen,
} from "lucide-react";
import Popover from "../../common/Popover";
import { LoadingDisplay } from "../../common/LoadingDisplay";
import { ErrorDisplay } from "../../common/ErrorDisplay";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCurrentUser } from "../../../hooks/useCurrentUser";

interface ChaptersDisplayProps {
    chapters: ChapterAttributesWithProgress[] | undefined;
    isLoading: boolean;
    error: Error | null;
    groupVolumes?: boolean;
    mangaId: string;
}

const ChapterOptionsButton = forwardRef<
    HTMLButtonElement,
    ButtonHTMLAttributes<HTMLButtonElement>
>((props, ref) => (
    <button
        ref={ref}
        type="button"
        onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            alert("More options coming soon!");
        }}
        className="btn-sm-secondary  hover:bg-secondary"
        {...props}
    >
        <EllipsisVertical />
    </button>
));

const ChapterComponent: FC<{
    chapter: ChapterAttributesWithProgress;
    mangaId: string;
}> = ({ mangaId, chapter }) => {
    const { data: user } = useCurrentUser();

    const [popoverOpen, setPopoverOpen] = useState(false);

    const queryClient = useQueryClient();

    const updateChapterProgress = useMutation({
        mutationFn: async (data: {
            chapterId: string;
            currentPage: number;
        }) => {
            const response = await fetch("/api/reading/chapterProgress", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    chapterId: data.chapterId,
                    currentPage: data.currentPage,
                }),
            });
            if (!response.ok) {
                throw new Error("Failed to update chapter progress");
            }
            return response.json();
        },

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["mangaChapters", mangaId],
            });
        },
        onError: (err) => {
            console.error("Failed to update chapter progress:", err);
            alert("Failed to update chapter progress");
        },
    });

    const handleMarkAsRead = () => {
        if (!chapter.total_pages) return;
        updateChapterProgress.mutate({
            chapterId: chapter.id.toString(),
            currentPage: chapter.total_pages,
        });
        setPopoverOpen(false);
    };

    const handleMarkAsUnread = () => {
        updateChapterProgress.mutate({
            chapterId: chapter.id.toString(),
            currentPage: 0,
        });
        setPopoverOpen(false);
    };

    const progress =
        chapter.total_pages && chapter.current_page
            ? (chapter.current_page / chapter.total_pages) * 100
            : 0;

    return (
        <div className="flex flex-col items-center group relative">
            <Link
                to={`/reader/${chapter.id}?startPage=${
                    chapter.current_page || 0
                }`}
                className="relative w-full aspect-[2/3] mb-2 rounded-md border-2 border-transparent group-hover:border-border transition-colors duration-100 block overflow-hidden"
            >
                <img
                    src={`/api/chapters/${chapter.id}/images/0`}
                    alt={`Cover for chapter ${chapter.chapter_number}`}
                    className="w-full h-full object-cover rounded-md transition-transform duration-300 ease-out group-hover:scale-105"
                    loading="lazy"
                />

                {/* Loading Placeholder */}
                <div className="absolute inset-0 bg-accent animate-pulse rounded-md -z-10"></div>

                {/* Progress Bar */}
                <div className="absolute left-0 bottom-0 w-full h-1">
                    <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${progress}%` }}
                    ></div>
                </div>
            </Link>
            <div className="absolute top-1 right-1 gap-1 opacity-0 group-hover:opacity-100 pointer-events-auto transition-opacity z-50">
                <Popover
                    open={popoverOpen}
                    setOpen={setPopoverOpen}
                    ButtonComponent={ChapterOptionsButton}
                    align="right"
                    popoverClassName=""
                >
                    <div className="bg-card flex flex-col gap-1 py-0">
                        <a
                            href={`/api/chapters/${chapter.id}/download`}
                            download
                            className="btn bg-transparent justify-start text-foreground shadow-none hover:bg-secondary"
                        >
                            <Download /> Download Chapter
                        </a>
                        <button
                            className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                            onClick={handleMarkAsRead}
                        >
                            <BookCheck /> Mark as read
                        </button>
                        <button
                            className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                            onClick={handleMarkAsUnread}
                        >
                            <BookX /> Mark as unread
                        </button>
                        {user && user.role === "admin" && (
                            <button
                                className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                                disabled
                            >
                                <Pen /> Edit Metadata
                            </button>
                        )}
                    </div>
                </Popover>
            </div>

            <Link
                to={`/reader/${chapter.id}?startPage=${
                    chapter.current_page || 0
                }`}
                className="text-lg font-semibold"
            >
                {chapter.title || "Untitled Chapter"}
            </Link>
            <p className="text-sm text-muted-foreground">
                {chapter.chapter_number
                    ? `Chapter ${chapter.chapter_number}`
                    : "No chapter number"}
            </p>
        </div>
    );
};

const ChaptersDisplay: FC<ChaptersDisplayProps> = ({
    chapters,
    isLoading,
    error,
    groupVolumes,
    mangaId,
}) => {
    if (isLoading) {
        return <LoadingDisplay message="Loading chapters..." />;
    }

    if (error) {
        return <ErrorDisplay error={error} />;
    }

    if (!chapters || chapters.length === 0) {
        return <ErrorDisplay error={"No chapters available"} />;
    }

    const volumes: number[] = Array.from(
        new Set(
            chapters
                .map((chapter) => chapter.volume_number)
                .filter((v): v is number => v != null)
        )
    ).sort((a, b) => a - b);

    const standaloneChapters = chapters.filter(
        (chapter) =>
            chapter.volume_number == null || chapter.volume_number === undefined
    );

    return (
        <div>
            {chapters.length === 0 ? (
                <p>No chapters available.</p>
            ) : (
                <>
                    {groupVolumes ? (
                        <div className="flex flex-col gap-5 mb-6">
                            {volumes.map((volume) => {
                                const volumeChapters = chapters.filter(
                                    (chapter) =>
                                        chapter.volume_number === volume
                                );
                                return (
                                    <div key={volume}>
                                        <h2 className="text-2xl font-bold mb-3">
                                            Volume {volume}
                                        </h2>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-5">
                                            {volumeChapters.map((chapter) => (
                                                <ChapterComponent
                                                    mangaId={mangaId}
                                                    chapter={chapter}
                                                    key={chapter.id}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                            {standaloneChapters.length > 0 && (
                                <div>
                                    <h2 className="text-2xl font-bold mb-3">
                                        Standalone Chapters
                                    </h2>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-5">
                                        {chapters
                                            .filter(
                                                (chapter) =>
                                                    chapter.volume_number ==
                                                    null
                                            )
                                            .map((chapter) => (
                                                <ChapterComponent
                                                    mangaId={mangaId}
                                                    chapter={chapter}
                                                    key={chapter.id}
                                                />
                                            ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-5 mb-6">
                            {chapters.map((chapter) => (
                                <ChapterComponent
                                    mangaId={mangaId}
                                    chapter={chapter}
                                    key={chapter.id}
                                />
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default ChaptersDisplay;
