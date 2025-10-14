import { useEffect, useState } from 'react';
import { MangaWithChapterCount } from '../../../common/interfaces/MangaAttributes';
import NoImage from '../icons/NoImage';

const MangaCover = ({
    manga,
    className,
    noImgClassName,
}: {
    manga: MangaWithChapterCount;
    className?: string;
    noImgClassName?: string;
}) => {
    const [hasError, setHasError] = useState(false);

    // Reset error state if manga or cover version changes
    useEffect(() => {
        setHasError(false);
    }, [manga.id, manga.cover_version]);

    if (hasError) {
        return <NoImage className={`aspect-2/3 rounded-md bg-secondary ${noImgClassName}`} />;
    }

    return (
        <img
            src={`/api/v1/mangas/${manga.id}/cover?v=${manga.cover_version}`}
            alt={manga.title + ' cover image'}
            className={`object-cover rounded-md ${className}`}
            loading="lazy"
            onError={() => {
                console.error('Failed to load cover image for manga', manga.id);
                setHasError(true);
            }}
        />
    );
};

export default MangaCover;
