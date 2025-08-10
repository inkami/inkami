import { FC } from "react";
import { ChapterAttributes } from "../../../../common/interfaces/ChapterAttributes";
import { Link } from "react-router";

interface ChaptersDisplayProps {
    chapters: ChapterAttributes[];
}

const ChaptersDisplay: FC<ChaptersDisplayProps> = ({ chapters }) => {
    return (
        <div>
            {chapters.length === 0 ? (
                <p>No chapters available.</p>
            ) : (
                <div className="flex flex-wrap gap-5">
                    {chapters.map((chapter) => (
                        <Link
                            to={`/read?m=${chapter.manga_id}&c=${chapter.id}`}
                            key={chapter.id}
                            className="flex flex-col items-center"
                        >
                            <img
                                src={`/api/chapters/${chapter.id}/images/0`}
                                alt={`Cover for chapter ${chapter.chapter_number}`}
                                className="w-32 h-48 object-cover rounded-md mb-2"
                                loading="lazy"
                            />
                            <h3 className="text-lg font-semibold">
                                {chapter.title || "Untitled Chapter"}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                                {chapter.chapter_number
                                    ? `Chapter ${chapter.chapter_number}`
                                    : "No chapter number"}
                            </p>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
};

export default ChaptersDisplay;
