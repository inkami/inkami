import { Link } from "react-router";
import Modal from "../../common/Modal";
import Popover from "../../common/Popover";
import {
    BookCheck,
    BookX,
    Download,
    EllipsisVertical,
    FileMinus2,
    Pen,
} from "lucide-react";
import { ButtonHTMLAttributes, FC, forwardRef, useState } from "react";
import { ChapterAttributesWithProgress } from "../../../../common/interfaces/ChapterAttributes";
import { useCurrentUser } from "../../../hooks/useCurrentUser";
import { useMutation, useQueryClient } from "@tanstack/react-query";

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
    const [deleteFirstImageConfirmOpen, setDeleteFirstImageConfirmOpen] =
        useState(false);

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

    const deleteFirstImage = useMutation({
        mutationFn: async (chapterId: string) => {
            const response = await fetch(
                `/api/chapters/${chapterId}/firstpage`,
                {
                    method: "DELETE",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    credentials: "include",
                }
            );
            if (!response.ok) {
                throw new Error("Failed to delete first image");
            }
            return response.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["mangaChapters", mangaId],
            });
        },
        onError: (err) => {
            console.error("Failed to delete first image:", err);
            alert("Failed to delete first image");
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
        <>
            <div className="flex flex-col items-center group relative">
                <Link
                    to={`/reader/${chapter.id}?startPage=${
                        chapter.current_page || 0
                    }`}
                    className="relative w-full aspect-[2/3] mb-2 rounded-md border-2 border-transparent group-hover:border-border transition-colors duration-100 block overflow-hidden"
                >
                    <img
                        src={`/api/chapters/${
                            chapter.id
                        }/images/0?ts=${Date.now()}`}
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
                                <>
                                    <button
                                        className="btn bg-transparent justify-start
                                    text-foreground shadow-none -mt-1
                                    hover:bg-secondary"
                                        onClick={() => {
                                            setDeleteFirstImageConfirmOpen(
                                                true
                                            );
                                            setPopoverOpen(false);
                                        }}
                                    >
                                        <FileMinus2 />
                                        Delete First Image
                                    </button>
                                    <button
                                        className="btn bg-transparent justify-start text-foreground shadow-none -mt-1 hover:bg-secondary"
                                        disabled
                                    >
                                        <Pen /> Edit Metadata
                                    </button>
                                </>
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
            {deleteFirstImageConfirmOpen && (
                <Modal
                    isOpen={deleteFirstImageConfirmOpen}
                    onClose={() => setDeleteFirstImageConfirmOpen(false)}
                >
                    <h2 className="text-xl font-semibold">
                        Confirm Delete First Image
                    </h2>
                    <p>
                        Are you sure you want to delete the first image of this
                        chapter? This will effect your local files and cannot be
                        undone.
                    </p>
                    <div className="flex justify-end gap-2">
                        <button
                            className="btn bg-secondary"
                            onClick={() =>
                                setDeleteFirstImageConfirmOpen(false)
                            }
                        >
                            Cancel
                        </button>
                        <button
                            className="btn-destructive"
                            onClick={() => {
                                deleteFirstImage.mutate(chapter.id.toString());
                                setDeleteFirstImageConfirmOpen(false);
                            }}
                        >
                            Confirm Delete
                        </button>
                    </div>
                </Modal>
            )}
        </>
    );
};

export default ChapterComponent;
