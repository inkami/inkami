import { FC } from "react";
import { MangaAttributes } from "../../../../common/interfaces/MangaAttributes";
import { Link } from "react-router";

interface MangasDisplayProps {
    mangas: MangaAttributes[];
}

const MangasDisplay: FC<MangasDisplayProps> = ({ mangas }) => {
    const coverURL = (mangaId: string, cover: string | null) => {
        if (!cover) return `/api/mangas/${mangaId}/fallbackcover`;
        if (cover.startsWith("http")) return cover;
        if (cover.startsWith("/")) return "/data" + cover;
        return "/data/" + cover;
    };

    return (
        <div className="flex flex-wrap gap-4">
            {mangas.map((manga) => (
                <Link
                    key={manga.id}
                    to={`/manga/${manga.id}`}
                    className="w-40 flex flex-col items-center group"
                >
                    {manga.cover && (
                        <div
                            className="w-full aspect-[2/3] overflow-hidden rounded-md mb-2 
                                       border-2 border-transparent group-hover:border-border 
                                       transition-colors duration-100"
                        >
                            <img
                                src={coverURL(manga.id, manga.cover)}
                                alt={
                                    (manga.display_title || manga.title) +
                                    " cover"
                                }
                                className="w-full h-full object-cover 
                                           transition-transform duration-300 ease-out group-hover:scale-105"
                            />
                        </div>
                    )}
                    <span className="text-center font-semibold line-clamp-1">
                        {manga.display_title || manga.title}
                    </span>
                    <span className="text-sm text-muted-foreground line-clamp-1">
                        {manga.author || "Unknown Author"}
                    </span>
                </Link>
            ))}
        </div>
    );
};

export default MangasDisplay;
