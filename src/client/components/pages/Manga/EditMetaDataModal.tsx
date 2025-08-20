import { FC, useState } from "react";
import {
    ContentRating,
    MangaStatus,
    MangaWithChapterCount,
} from "../../../../common/interfaces/MangaAttributes";
import Modal from "../../common/Modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";

interface EditMetaDataModalProps {
    manga: MangaWithChapterCount;
    isOpen: boolean;
    onClose: () => void;
}

const EditMetaDataModal: FC<EditMetaDataModalProps> = ({
    manga,
    isOpen,
    onClose,
}) => {
    const [activeTab, setActiveTab] = useState("general");

    const [title, setTitle] = useState(manga.display_title || "");
    const [altTitle, setAltTitle] = useState(manga.alt_title || "");
    const [description, setDescription] = useState(manga.description || "");
    const [author, setAuthor] = useState(manga.author || "");
    const [artist, setArtist] = useState(manga.artist || "");

    const [tags, setTags] = useState(manga.tags || "");
    const [contentRating, setContentRating] = useState<ContentRating>(
        manga.content_rating || "safe"
    );
    const [nsfw, setNsfw] = useState(manga.nsfw || false);
    const [status, setStatus] = useState<MangaStatus>(
        manga.status || "ongoing"
    );
    const [language, setLanguage] = useState(manga.language || "");
    const [cover, setCover] = useState(manga.cover || "");

    const updateManga = async ({
        mangaId,
        data,
    }: {
        mangaId: string;
        data: Partial<MangaWithChapterCount>;
    }) => {
        const res = await fetch(`/api/mangas/${mangaId}`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        });
        if (!res.ok)
            throw new Error("Failed to update manga", {
                cause: await res.json(),
            });
        return res.json();
    };

    const queryClient = useQueryClient();
    const navigate = useNavigate();

    const mutation = useMutation({
        mutationFn: updateManga,
        onMutate: async ({ mangaId, data }) => {
            await queryClient.cancelQueries({ queryKey: ["manga", mangaId] });
            const previousManga = queryClient.getQueryData(["manga", mangaId]);

            queryClient.setQueryData(["manga", mangaId], (old: any) => {
                return {
                    ...old,
                    ...data,
                };
            });
            return { previousManga };
        },
        onError: (err, variables, context) => {
            if (context?.previousManga) {
                queryClient.setQueryData(
                    ["manga", variables.mangaId],
                    context.previousManga
                );
            }
        },
        onSuccess: (data, variables) => {
            onClose();
        },
        onSettled: (data, error, variables) => {
            queryClient.invalidateQueries({
                queryKey: ["manga", variables.mangaId],
            });
        },
    });

    const sections = [
        {
            id: "general",
            label: "General",
        },
        {
            id: "tags-content",
            label: "Tags & Content",
        },
        {
            id: "cover",
            label: "Cover",
        },
    ];

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <form
                onSubmit={() => {
                    mutation.mutate({
                        mangaId: manga.id.toString(),
                        data: {
                            title,
                            alt_title: altTitle,
                            description,
                            author,
                            artist,
                            tags,
                            content_rating: contentRating,
                            nsfw,
                            status,
                            language,
                            cover,
                        },
                    });
                }}
            >
                <div className="tabs w-full">
                    <nav
                        role="tablist"
                        aria-orientation="horizontal"
                        className="w-full mb-6"
                    >
                        {sections.map((section) => (
                            <button
                                key={section.id}
                                className="tab tab-bordered"
                                type="button"
                                role="tab"
                                aria-selected={activeTab === section.id}
                                id={`tab-${section.id}`}
                                aria-controls={`tabpanel-${section.id}`}
                                onClick={() => setActiveTab(section.id)}
                            >
                                {section.label}
                            </button>
                        ))}
                    </nav>
                </div>
                {sections.map((section) => (
                    <div
                        key={section.id}
                        id={`tabpanel-${section.id}`}
                        role="tabpanel"
                        aria-labelledby={`tab-${section.id}`}
                        className={`grid gap-6 ${
                            activeTab === section.id ? "block" : "hidden"
                        }`}
                    >
                        {section.id === "general" && (
                            <div className="form grid gap-6">
                                <div className="flex flex-col md:flex-row gap-3">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="title">Title</label>
                                        <input
                                            type="text"
                                            id="title"
                                            defaultValue={title}
                                            placeholder={manga.title}
                                            onChange={(e) =>
                                                setTitle(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="alttitle">
                                            Alternative Title
                                        </label>
                                        <input
                                            type="text"
                                            id="alttitle"
                                            placeholder="e.g. Japanese Title"
                                            defaultValue={altTitle}
                                            onChange={(e) =>
                                                setAltTitle(e.target.value)
                                            }
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-3">
                                    <label htmlFor="description">
                                        Description
                                    </label>
                                    <textarea
                                        id="description"
                                        className="textarea textarea-bordered w-full custom-scrollbar max-h-100"
                                        placeholder="Description"
                                        onChange={(e) =>
                                            setDescription(e.target.value)
                                        }
                                        rows={5}
                                        defaultValue={description}
                                    />
                                </div>
                                <div className="flex flex-col md:flex-row gap-3">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="author">Author</label>
                                        <input
                                            type="text"
                                            id="author"
                                            defaultValue={author}
                                            placeholder={
                                                manga.author || "Author Name"
                                            }
                                            onChange={(e) =>
                                                setAuthor(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="artist">Artist</label>
                                        <input
                                            type="text"
                                            id="artist"
                                            placeholder={
                                                manga.artist || "Artist Name"
                                            }
                                            defaultValue={artist}
                                            onChange={(e) =>
                                                setArtist(e.target.value)
                                            }
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                        {section.id === "tags-content" && (
                            <div className="form grid gap-6">
                                <div className="grid gap-3">
                                    <label htmlFor="tags">Tags</label>
                                    <input
                                        type="text"
                                        id="tags"
                                        placeholder={
                                            manga.tags ||
                                            "e.g. Action,Adventure,Fantasy"
                                        }
                                        defaultValue={tags}
                                        onChange={(e) =>
                                            setTags(e.target.value)
                                        }
                                    />
                                </div>
                                <div className="flex flex-col md:flex-row gap-3 w-full">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="content-rating">
                                            Content Rating
                                        </label>
                                        <select
                                            className="select w-full"
                                            id="content-rating"
                                            defaultValue={contentRating}
                                            onChange={(e) =>
                                                setContentRating(
                                                    e.target
                                                        .value as ContentRating
                                                )
                                            }
                                        >
                                            <option value="safe">Safe</option>
                                            <option value="suggestive">
                                                Suggestive
                                            </option>
                                            <option value="erotica">
                                                Erotica
                                            </option>
                                            <option value="pornographic">
                                                Pornographic
                                            </option>
                                        </select>
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="nsfw">NSFW</label>
                                        <select
                                            className="select w-full"
                                            id="nsfw"
                                            defaultValue={nsfw ? "yes" : "no"}
                                            onChange={(e) =>
                                                setNsfw(
                                                    e.target.value === "yes"
                                                )
                                            }
                                        >
                                            <option value="yes">Yes</option>
                                            <option value="no">No</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="flex flex-col md:flex-row gap-3 w-full">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="lang">Language</label>
                                        <input
                                            type="text"
                                            id="lang"
                                            placeholder={
                                                manga.language ||
                                                "e.g. English, de, jp-JP"
                                            }
                                            defaultValue={language}
                                            onChange={(e) =>
                                                setLanguage(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="status">Status</label>
                                        <select
                                            className="select w-full"
                                            id="status"
                                            defaultValue={status}
                                            onChange={(e) =>
                                                setStatus(
                                                    e.target
                                                        .value as MangaStatus
                                                )
                                            }
                                        >
                                            <option value="ongoing">
                                                Ongoing
                                            </option>
                                            <option value="completed">
                                                Completed
                                            </option>
                                            <option value="hiatus">
                                                Hiatus
                                            </option>
                                            <option value="cancelled">
                                                Cancelled
                                            </option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}
                        {section.id === "cover" && (
                            <div className="form grid gap-6">
                                <div className="grid gap-3">
                                    <label htmlFor="tags">Cover</label>
                                    <input
                                        type="text"
                                        id="tags"
                                        placeholder={
                                            manga.cover ||
                                            "e.g. https://example.com/cover.jpg, /path/to/cover.jpg"
                                        }
                                        defaultValue={cover}
                                        onChange={(e) =>
                                            setCover(e.target.value)
                                        }
                                    />
                                </div>
                            </div>
                        )}
                        <div className="flex items-center justify-end gap-3">
                            <button
                                type="button"
                                className="btn-ghost"
                                onClick={onClose}
                            >
                                Cancel
                            </button>
                            <button
                                className="btn"
                                type="submit"
                                disabled={mutation.isPending}
                            >
                                {mutation.isPending
                                    ? "Saving..."
                                    : "Save Changes"}
                            </button>
                        </div>
                    </div>
                ))}
            </form>
        </Modal>
    );
};

export default EditMetaDataModal;
