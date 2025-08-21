import { FC } from "react";
import { ChapterAttributesWithProgress } from "../../../../common/interfaces/ChapterAttributes";
import { LoadingDisplay } from "../../common/LoadingDisplay";
import { ErrorDisplay } from "../../common/ErrorDisplay";
import ChapterComponent from "./ChapterComponent";

interface ChaptersDisplayProps {
    chapters: ChapterAttributesWithProgress[] | undefined;
    isLoading: boolean;
    error: Error | null;
    groupVolumes?: boolean;
    mangaId: string;
}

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
