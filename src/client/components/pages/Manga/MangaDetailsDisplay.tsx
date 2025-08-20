import { FC, JSX } from "react";
import {
    ContentRating,
    MangaWithChapterCount,
} from "../../../../common/interfaces/MangaAttributes";
import { getCoverURL } from "../../../util/coverImage";
import {
    BookOpenText,
    Brush,
    Flame,
    Grid2X2Plus,
    LoaderCircle,
    Moon,
    NotebookPen,
    OctagonAlert,
    Pen,
    Play,
    ScanSearch,
    Smile,
    TriangleAlert,
} from "lucide-react";
import NoImage from "../../icons/NoImage";
import { ReadingStateAttributes } from "../../../../common/interfaces/ReadingStateAttributes";
import { Link } from "react-router";
import { useCurrentUser } from "../../../hooks/useCurrentUser";

export interface EnhancedReadingState extends ReadingStateAttributes {
    current_page: number;
}

interface MangaDetailsDisplayProps {
    manga: MangaWithChapterCount;
    readingState: EnhancedReadingState | null;
    showEditMetadataModal: () => void;
    onRescanClick: () => void;
    isRescanLoading: boolean;
}

const MangaDetailsDisplay: FC<MangaDetailsDisplayProps> = ({
    manga,
    showEditMetadataModal,
    readingState,
    onRescanClick,
    isRescanLoading,
}) => {
    const { data: user } = useCurrentUser();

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

    const contentRatingIconMap: Record<ContentRating, JSX.Element> = {
        safe: <Smile className="h-4 w-4" />,
        suggestive: <Moon className="h-4 w-4" />,
        erotica: <Flame className="h-4 w-4" />,
        pornographic: <OctagonAlert className="h-4 w-4" />,
    };

    // alrt tags first, then warning tags, then others
    const sortedTags = manga.tags
        ? manga.tags
              .split(",")
              .map((tag) => tag.trim().toLowerCase())
              .sort((a, b) => {
                  if (alertTags.includes(a) && !alertTags.includes(b))
                      return -1;
                  if (!alertTags.includes(a) && alertTags.includes(b)) return 1;
                  if (warningTags.includes(a) && !warningTags.includes(b))
                      return -1;
                  if (!warningTags.includes(a) && warningTags.includes(b))
                      return 1;
                  return a.localeCompare(b);
              })
        : [];

    return (
        <div className="flex flex-col gap-6">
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
                        {manga.nsfw && (
                            <span className="badge bg-destructive">
                                <TriangleAlert />
                                NSFW
                            </span>
                        )}
                        {sortedTags.length > 0 &&
                            sortedTags.map((tag, index) => (
                                <span
                                    className={
                                        warningTags.includes(tag.toLowerCase())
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
                    {manga.description && (
                        <p className="text-muted-foreground line-clamp-3">
                            {manga.description}
                        </p>
                    )}
                    {manga.content_rating && (
                        <div
                            className={
                                "flex items-center gap-2 mt-3 rating-" +
                                manga.content_rating
                            }
                        >
                            {contentRatingIconMap[manga.content_rating]}
                            {manga.content_rating[0].toUpperCase() +
                                manga.content_rating.slice(1)}
                        </div>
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
                    <div className="flex items-center gap-2 mt-3">
                        <BookOpenText className="h-4 w-4" />
                        <span>
                            {manga.chapterCount} Chapter
                            {manga.chapterCount > 1 ? "s" : ""}
                        </span>
                    </div>
                </div>
            </div>
            <div className="flex flex-col md:flex-row flex-center gap-3">
                {readingState?.last_read_chapter_id && (
                    <Link
                        to={`/reader/${readingState.last_read_chapter_id}?startPage=${readingState.current_page}`}
                        className="btn"
                    >
                        <Play />
                        Continue Reading
                    </Link>
                )}
                <button className="btn btn-secondary">
                    <Grid2X2Plus />
                    Add to Collection
                </button>
                {user && user.role === "admin" && (
                    <>
                        <button
                            className="btn btn-secondary"
                            onClick={showEditMetadataModal}
                        >
                            <Pen />
                            Edit Metadata
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={onRescanClick}
                            disabled={isRescanLoading}
                        >
                            {isRescanLoading ? (
                                <>
                                    <LoaderCircle className="animate-spin" />
                                    Scanning...
                                </>
                            ) : (
                                <>
                                    <ScanSearch />
                                    Rescan Chapters
                                </>
                            )}
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};

export default MangaDetailsDisplay;
