import { FC } from "react";
import { ChapterAttributesWithProgress } from "../../../../common/interfaces/ChapterAttributes";
import { Link } from "react-router";
import { Download } from "lucide-react";

interface ChaptersDisplayProps {
    chapters: ChapterAttributesWithProgress[];
    groupVolumes?: boolean;
}

const ChapterComponent: FC<{ chapter: ChapterAttributesWithProgress }> = ({
    chapter,
}) => {
    return (
        <Link
            to={`/reader/${chapter.id}?startPage=${chapter.current_page || 0}`}
            key={chapter.id}
            className="flex flex-col items-center group"
        >
            <div className="relative w-32 h-48 mb-2 rounded-md border-2 border-transparent group-hover:border-border transition-colors duration-100 overflow-hidden">
                <img
                    src={`/api/chapters/${chapter.id}/images/0`}
                    alt={`Cover for chapter ${chapter.chapter_number}`}
                    className="w-32 h-48 object-cover rounded-md transition-transform duration-300 ease-out group-hover:scale-105"
                    loading="lazy"
                />
                <div className="absolute inset-0 bg-accent animate-pulse rounded-md -z-10"></div>

                <a
                    href={`/api/chapters/${chapter.id}/download`}
                    download
                    onClick={(e) => e.stopPropagation()}
                    className="btn-sm-secondary absolute bottom-1 right-1 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity z-50 hover:bg-secondary"
                >
                    <Download />
                </a>
            </div>
            <h3 className="text-lg font-semibold">
                {chapter.title || "Untitled Chapter"}
            </h3>
            <p className="text-sm text-muted-foreground">
                {chapter.chapter_number
                    ? `Chapter ${chapter.chapter_number}`
                    : "No chapter number"}
            </p>
        </Link>
    );
};

const ChaptersDisplay: FC<ChaptersDisplayProps> = ({
    chapters,
    groupVolumes,
}) => {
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
                                        <div className="flex flex-wrap gap-5">
                                            {volumeChapters.map((chapter) => (
                                                <ChapterComponent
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
                                    <div className="flex flex-wrap gap-5">
                                        {chapters
                                            .filter(
                                                (chapter) =>
                                                    chapter.volume_number ==
                                                    null
                                            )
                                            .map((chapter) => (
                                                <ChapterComponent
                                                    chapter={chapter}
                                                    key={chapter.id}
                                                />
                                            ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-5 mb-6">
                            {chapters.map((chapter) => (
                                <ChapterComponent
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
