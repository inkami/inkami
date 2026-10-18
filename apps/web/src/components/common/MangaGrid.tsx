import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { MangaWithChapterCount } from '@inkami/shared/interfaces/MangaAttributes';
import { Cover } from '@/components/common/Cover';
import { useCoverBlur } from '@/hooks/useCoverBlur';

export function mangaCoverUrl(manga: { id: string; cover_version: number }) {
    return `/api/v1/mangas/${manga.id}/cover?v=${manga.cover_version}`;
}

/** Volume-only mangas (every file a whole volume) are counted in volumes instead of chapters. */
function countKey(manga: MangaWithChapterCount) {
    const plural = manga.chapterCount > 1;
    if (manga.volumesOnly) return plural ? 'main:volume_count_plural' : 'main:volume_count';
    return plural ? 'main:chapter_count_plural' : 'main:chapter_count';
}

export function MangaGrid({ mangas }: { mangas: MangaWithChapterCount[] }) {
    const { t } = useTranslation(['main']);
    const shouldBlur = useCoverBlur();

    return (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {mangas.map((manga) => {
                const title = manga.display_title || manga.title;
                return (
                    <li key={manga.id}>
                        <Link
                            to={`/manga/${manga.id}`}
                            className="group flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <Cover
                                src={mangaCoverUrl(manga)}
                                alt={t('main:manga_cover', { manga: title })}
                                blurred={shouldBlur(manga.content_rating)}
                            />
                            <div className="min-w-0 px-0.5">
                                <p className="truncate text-sm font-semibold" title={title}>
                                    {title}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                    {manga.chapterCount > 0
                                        ? t(countKey(manga), { count: manga.chapterCount })
                                        : t('main:no_chapters')}
                                </p>
                            </div>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
