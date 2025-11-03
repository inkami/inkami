import { useTranslation } from 'react-i18next';
import { StatsAttributes } from '../../../../common/interfaces/StatsAttributes';
import { useApiQuery } from '../../../hooks/rq';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Pie, Doughnut } from 'react-chartjs-2';
import Tag from '../../common/Tag';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { Folder } from 'lucide-react';

ChartJS.register(ArcElement, Tooltip, Legend);

/**
 * Converts bytes to a human-readable size format
 * @param bytes The size in bytes
 * @returns The size in a human-readable format
 */
const bytesToSize = (bytes: number) => {
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    if (bytes === 0) return '0 Byte';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
};

interface FolderSizeStatSectionProps {
    folder: string;
    usedBytes: number;
    maxPossibleBytes: number;
    freeBytes: number;
}

const FolderSizeStatSection = ({
    folder,
    usedBytes,
    maxPossibleBytes,
    freeBytes,
}: FolderSizeStatSectionProps) => {
    const fsUsedBytes = maxPossibleBytes - freeBytes;

    return (
        <div className="card w-full p-4 flex-col items-center gap-4">
            <div className="grid w-full">
                <div className="grid grid-cols-[auto_auto_1fr] gap-4 items-center">
                    <Folder />
                    <span className="font-semibold">
                        {folder}{' '}
                        <span className="text-sm text-muted-foreground">
                            ({bytesToSize(usedBytes)})
                        </span>
                    </span>
                    <span className="text-sm text-muted-foreground text-right">
                        {bytesToSize(fsUsedBytes)} / {bytesToSize(maxPossibleBytes)}
                    </span>
                </div>
            </div>

            {/* Loading bar */}
            <div className="w-full bg-muted h-2 rounded">
                <div
                    className="bg-primary h-2 rounded"
                    style={{
                        width: `${(fsUsedBytes / maxPossibleBytes) * 100}%`,
                    }}
                />
            </div>
        </div>
    );
};

const StatsSection = () => {
    const { t } = useTranslation(['common', 'dashboard']);

    const {
        data: stats,
        isLoading,
        isError,
    } = useApiQuery<StatsAttributes>(['stats'], '/api/v1/stats');

    const contentRatingChartData = {
        labels: [
            t('common:content_rating_safe'),
            t('common:content_rating_suggestive'),
            t('common:content_rating_erotica'),
            t('common:content_rating_pornographic'),
        ],
        datasets: [
            {
                label: t('dashboard:num_of_mangas'),
                data: [
                    stats?.mangasPerContentRating.safe,
                    stats?.mangasPerContentRating.suggestive,
                    stats?.mangasPerContentRating.erotica,
                    stats?.mangasPerContentRating.pornographic,
                ],
                backgroundColor: [
                    'rgba(34, 197, 94, 0.5)', // Safe - green
                    'rgba(250, 204, 21, 0.5)', // Suggestive - yellow
                    'rgba(249, 115, 22, 0.5)', // Erotica - orange
                    'rgba(239, 68, 68, 0.5)', // Pornographic - red
                ],
                borderColor: [
                    'rgba(34, 197, 94, 1)',
                    'rgba(250, 204, 21, 1)',
                    'rgba(249, 115, 22, 1)',
                    'rgba(239, 68, 68, 1)',
                ],
                borderWidth: 2,
            },
        ],
    };

    const chapterTypeChartData = {
        labels: ['CBZ', 'CBT', t('dashboard:folder')],
        datasets: [
            {
                label: t('dashboard:num_of_chapters'),
                data: [
                    stats?.chaptersPerChapterType.cbz,
                    stats?.chaptersPerChapterType.cbt,
                    stats?.chaptersPerChapterType.folder,
                ],
                backgroundColor: [
                    'rgba(59, 130, 246, 0.5)',
                    'rgba(34, 197, 94, 0.5)',
                    'rgba(107, 114, 128, 0.5)',
                ],
                borderColor: [
                    'rgba(59, 130, 246, 1)',
                    'rgba(34, 197, 94, 1)',
                    'rgba(107, 114, 128, 1)',
                ],
                borderWidth: 2,
            },
        ],
    };

    const tagColorsChartData = {
        labels: [t('common:color_normal'), t('common:color_yellow'), t('common:color_red')],
        datasets: [
            {
                label: t('dashboard:num_of_tags'),
                data: [
                    stats?.tagsPerColor.normal,
                    stats?.tagsPerColor.yellow,
                    stats?.tagsPerColor.red,
                ],
                backgroundColor: [
                    'rgba(107, 114, 128, 0.5)', // Normal - gray
                    'rgba(250, 204, 21, 0.5)', // Yellow - yellow
                    'rgba(239, 68, 68, 0.5)', // Red - red
                ],
                borderColor: [
                    'rgba(107, 114, 128, 1)',
                    'rgba(250, 204, 21, 1)',
                    'rgba(239, 68, 68, 1)',
                ],
                borderWidth: 2,
            },
        ],
    };

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_stats')}
            </h2>

            {isLoading && <LoadingDisplay message={t('dashboard:loading_stats')} />}
            {isError && <ErrorDisplay error={t('dashboard:error_loading_stats')} />}

            {!isError && !isLoading && stats! && (
                <div className="flex flex-col gap-3">
                    <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3 w-full">
                        <div className="card p-4 gap-1 grow settings-card-bg">
                            <span className="text-sm text-muted-foreground">
                                {t('dashboard:total_mangas')}:
                            </span>
                            <span className="text-4xl font-bold font-mono">
                                {stats.totalManga.toLocaleString()}
                            </span>
                        </div>
                        <div className="card p-4 gap-1 grow settings-card-bg">
                            <span className="text-sm text-muted-foreground">
                                {t('dashboard:total_chapters')}:
                            </span>
                            <span className="text-4xl font-bold font-mono">
                                {stats.totalChapters.toLocaleString()}
                            </span>
                        </div>
                        <div className="card p-4 gap-1 grow settings-card-bg sm:col-span-2 md:col-span-1">
                            <span className="text-sm text-muted-foreground">
                                {t('dashboard:total_pages')}:
                            </span>
                            <span className="text-4xl font-bold font-mono">
                                {stats.totalPages.toLocaleString()}
                            </span>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="card p-4 settings-card-bg">
                            <span className="text-sm text-muted-foreground">
                                {t('dashboard:chapters_by_type')}:
                            </span>
                            <Doughnut data={chapterTypeChartData} />
                        </div>
                        <div className="card p-4 settings-card-bg">
                            <span className="text-sm text-muted-foreground">
                                {t('dashboard:manga_content_ratings')}:
                            </span>
                            <Doughnut data={contentRatingChartData} />
                        </div>
                        <div className="card p-4 settings-card-bg">
                            <span className="text-sm text-muted-foreground">
                                {t('dashboard:tags_by_color')}:
                            </span>
                            <Pie data={tagColorsChartData} />
                        </div>
                        <div className="card p-4 settings-card-bg">
                            <span className="text-sm text-muted-foreground">
                                {t('dashboard:top_tags')}:
                            </span>
                            <table className="w-full text-left">
                                <thead>
                                    <tr>
                                        <th className="p-2">{t('dashboard:color')}</th>
                                        <th className="p-2 text-right">
                                            {t('dashboard:usage_count')}
                                        </th>
                                        <th className="p-2 text-right">
                                            {t('dashboard:usage_percentage')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {stats.topTags.map((tag) => (
                                        <tr key={tag.id} className="border-t border-border">
                                            <td className="p-2">
                                                <Tag name={tag.name} color={tag.color} />
                                            </td>
                                            <td className="p-2 text-right">{tag.usageCount}</td>
                                            <td className="p-2 text-right">
                                                {(
                                                    (tag.usageCount / stats.totalManga) *
                                                    100
                                                ).toFixed()}
                                                %
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="grid gap-3 w-full">
                        <FolderSizeStatSection
                            folder="/library"
                            freeBytes={stats.fsStats.library.freeBytes}
                            usedBytes={stats.fsStats.library.usedBytes}
                            maxPossibleBytes={stats.fsStats.library.maxPossibleBytes}
                        />
                        <FolderSizeStatSection
                            folder="/config"
                            freeBytes={stats.fsStats.config.freeBytes}
                            usedBytes={stats.fsStats.config.usedBytes}
                            maxPossibleBytes={stats.fsStats.config.maxPossibleBytes}
                        />
                    </div>
                </div>
            )}
        </section>
    );
};

export default StatsSection;
