import { FC } from 'react';
import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import MangaCover from '../../common/MangaCover';

interface MangasDisplayProps {
    mangas: MangaWithChapterCount[];
}

const MangasDisplay: FC<MangasDisplayProps> = ({ mangas }) => {
    const { t } = useTranslation(['main']);

    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {mangas.map((manga) => (
                <Link
                    key={manga.id}
                    to={`/manga/${manga.id}`}
                    className="flex flex-col items-center group"
                >
                    <div
                        className="relative w-full aspect-[2/3] overflow-hidden rounded-md mb-2 
                                       border-2 border-transparent group-hover:border-border 
                                       transition-colors duration-100 bg-secondary"
                    >
                        {/* {manga.cover ? (
                            <>
                                <img
                                    src={`/api/v1/mangas/${manga.id}/cover`}
                                    alt={t('main:manga_cover', {
                                        manga: manga.display_title || manga.title,
                                    })}
                                    onError={(e) => {
                                        console.error(
                                            'Failed to load cover image for manga',
                                            manga.id
                                        );
                                        e.currentTarget.src = '/noImage.svg';
                                        e.currentTarget.alt = t('main:placeholder_cover_image');
                                    }}
                                    className="w-full h-full object-cover rounded-md 
                                           transition-transform duration-300 ease-out group-hover:scale-105"
                                    loading="lazy"
                                />
                                <div className="absolute inset-0 bg-accent animate-pulse rounded-md -z-10"></div>
                            </>
                        ) : (
                            <NoImage />
                        )} */}
                        <MangaCover
                            manga={manga}
                            className="transition-transform duration-300 ease-out group-hover:scale-105"
                        />
                    </div>
                    <span className="text-center font-semibold line-clamp-1">
                        {manga.display_title || manga.title}
                    </span>
                    <span className="text-sm text-muted-foreground line-clamp-1">
                        {manga.chapterCount > 0
                            ? manga.chapterCount > 1
                                ? t('main:chapter_count_plural', { count: manga.chapterCount })
                                : t('main:chapter_count', { count: manga.chapterCount })
                            : t('main:no_chapters')}
                    </span>
                </Link>
            ))}
        </div>
    );
};

export default MangasDisplay;
