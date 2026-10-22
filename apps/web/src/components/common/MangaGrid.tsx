import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { MangaWithBookCounts } from '@inkami/shared/interfaces/MangaAttributes';
import { Cover } from '@/components/common/Cover';
import { useCoverBlur } from '@/hooks/useCoverBlur';
import { bookCountLabel } from '@/lib/bookLabel';

export function mangaCoverUrl(manga: { id: string; cover_version: number }) {
    return `/api/v1/mangas/${manga.id}/cover?v=${manga.cover_version}`;
}

export function MangaGrid({ mangas }: { mangas: MangaWithBookCounts[] }) {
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
                                    {manga.bookCount > 0
                                        ? bookCountLabel(t, manga, 'main')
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
