import { FC } from "react";
import { MangaAttributes } from "../../../../common/interfaces/MangaAttributes";
import { getCoverURL } from "../../../util/coverImage";
import { Brush, NotebookPen } from "lucide-react";
import NoImage from "../../icons/NoImage";

interface MangaDetailsDisplayProps {
    manga: MangaAttributes;
}

const MangaDetailsDisplay: FC<MangaDetailsDisplayProps> = ({ manga }) => {
    const warningTags = ["suggestive"];
    const alertTags = [
        "pornographic",
        "explicit",
        "hentai",
        "doujinshi",
        "ecchi",
        "nsfw",
        "gore",
        "sexual violence",
        "sexual content",
        "sexual",
    ];

    return (
        <div className="w-full flex flex-col md:flex-row gap-6">
            {manga.cover ? (
                <img
                    src={getCoverURL(manga.id, manga.cover)}
                    alt={manga.title + " cover image"}
                    className="aspect-2/3 w-50 object-cover rounded-md"
                />
            ) : (
                <NoImage className="aspect-2/3 rounded-md bg-secondary w-50 min-w-50" />
            )}
            <div>
                <h1 className="text-4xl mb-3 font-semibold">
                    {manga.display_title || manga.title}
                </h1>
                <div className="flex flex-wrap gap-1.5 mb-3">
                    {manga.tags &&
                        manga.tags.split(",").map((tag, index) => (
                            <span
                                className={
                                    warningTags.includes(tag.toLowerCase())
                                        ? "badge bg-orange-400"
                                        : alertTags.includes(tag.toLowerCase())
                                        ? "badge-destructive"
                                        : "badge-secondary"
                                }
                                key={index}
                            >
                                {tag.trim().toUpperCase()}
                            </span>
                        ))}
                </div>
                {manga.description && (
                    <p className="text-muted-foreground line-clamp-3">
                        {manga.description}
                    </p>
                )}
                {manga.author && (
                    <div
                        className="flex items-center gap-2 mt-3"
                        title="Author"
                    >
                        <NotebookPen className="h-4 w-4" />
                        <span>{manga.author}</span>
                    </div>
                )}
                {manga.artist && (
                    <div
                        className="flex items-center gap-2 mt-3"
                        title="Artist"
                    >
                        <Brush className="h-4 w-4" />
                        <span>{manga.artist}</span>
                    </div>
                )}
            </div>
        </div>
    );
};

export default MangaDetailsDisplay;
