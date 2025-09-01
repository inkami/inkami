import { StatsAttributes } from '../../../../common/interfaces/StatsAttributes';
import { useApiQuery } from '../../../hooks/rq';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Pie } from 'react-chartjs-2';

ChartJS.register(ArcElement, Tooltip, Legend);

const StatsSection = () => {
    const {
        data: stats,
        isLoading,
        isError,
    } = useApiQuery<StatsAttributes>(['stats'], '/api/v1/stats');

    const contentRatingChartData = {
        labels: ['Safe', 'Suggestive', 'Erotica', 'Pornographic'],
        datasets: [
            {
                label: '# of Mangas',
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
        labels: ['CBZ', 'CBR', 'Folder'],
        datasets: [
            {
                label: '# of Chapters',
                data: [
                    stats?.chaptersPerChapterType.cbz,
                    stats?.chaptersPerChapterType.cbr,
                    stats?.chaptersPerChapterType.folder,
                ],
                backgroundColor: [
                    'rgba(59, 130, 246, 0.5)',
                    'rgba(139, 92, 246, 0.5)',
                    'rgba(107, 114, 128, 0.5)',
                ],
                borderColor: [
                    'rgba(59, 130, 246, 1)',
                    'rgba(139, 92, 246, 1)',
                    'rgba(107, 114, 128, 1)',
                ],
                borderWidth: 2,
            },
        ],
    };

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                Statistics
            </h2>

            {isLoading && <p>Loading statistics...</p>}
            {isError && <p>Error loading statistics.</p>}

            {!isError && !isLoading && stats! && (
                <div className="flex flex-col gap-3">
                    <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3 w-full">
                        <div className="card p-4 gap-1 grow bg-secondary/70">
                            <span className="text-sm text-muted-foreground">Total Mangas:</span>
                            <span className="text-4xl font-bold font-mono">
                                {stats.totalManga.toLocaleString()}
                            </span>
                        </div>
                        <div className="card p-4 gap-1 grow bg-secondary/70">
                            <span className="text-sm text-muted-foreground">Total Chapters:</span>
                            <span className="text-4xl font-bold font-mono">
                                {stats.totalChapters.toLocaleString()}
                            </span>
                        </div>
                        <div className="card p-4 gap-1 grow bg-secondary/70 sm:col-span-2 md:col-span-1">
                            <span className="text-sm text-muted-foreground">Total Pages:</span>
                            <span className="text-4xl font-bold font-mono">
                                {stats.totalPages.toLocaleString()}
                            </span>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="card p-4 bg-secondary/70">
                            <span className="text-sm text-muted-foreground">Chapters by Type:</span>
                            <Pie data={chapterTypeChartData} />
                        </div>
                        <div className="card p-4 bg-secondary/70">
                            <span className="text-sm text-muted-foreground">
                                Manga Content Ratings:
                            </span>
                            <Pie data={contentRatingChartData} />
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};

export default StatsSection;
