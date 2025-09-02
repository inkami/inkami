import { FC } from 'react';
import { ContinueReadingData } from '../../../../common/interfaces/ContinueReadingData';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';

interface ContinueReadingSectionProps {
    data: ContinueReadingData[];
}

const ChapterCard: FC<{ chapter: ContinueReadingData }> = ({ chapter }) => {
    const { t } = useTranslation(['main']);

    const progress =
        chapter.total_pages && chapter.current_page
            ? (chapter.current_page / chapter.total_pages) * 100
            : 0;

    return (
        <div className="flex flex-col items-center group relative">
            <Link
                to={`/reader/${chapter.chapter_id}?startPage=${chapter.current_page || 0}`}
                className="relative w-full aspect-[2/3] mb-2 rounded-md border-2 border-transparent group-hover:border-border transition-colors duration-100 block overflow-hidden"
            >
                <img
                    src={`/api/v1/chapters/${chapter.chapter_id}/images/0`}
                    alt={t('main:chapter_cover', { chapter: chapter.chapter_number })}
                    className="w-full h-full object-cover rounded-md transition-transform duration-300 ease-out group-hover:scale-105"
                    loading="lazy"
                />

                {/* Loading Placeholder */}
                <div className="absolute inset-0 bg-accent animate-pulse rounded-md -z-10"></div>

                {/* Progress Bar */}
                <div className="absolute left-0 bottom-0 w-full h-1">
                    <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${progress}%` }}
                    ></div>
                </div>
            </Link>

            <Link
                to={`/reader/${chapter.chapter_id}?startPage=${chapter.current_page || 0}`}
                className="text-lg font-semibold"
            >
                {chapter.chapter_title || t('main:untitled_chapter')}
            </Link>
            <p className="text-sm text-muted-foreground">
                {chapter.chapter_number
                    ? t('main:chapter_num', { count: chapter.chapter_number })
                    : t('main:no_chapter_num')}
            </p>
        </div>
    );
};

const ContinueReadingSection: FC<ContinueReadingSectionProps> = ({ data }) => {
    return (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-5">
            {data.map((chapter) => (
                <ChapterCard key={chapter.chapter_id} chapter={chapter} />
            ))}
        </div>
    );
};

export default ContinueReadingSection;
