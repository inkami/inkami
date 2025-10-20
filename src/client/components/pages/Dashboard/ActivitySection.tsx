import { FC, useEffect, useRef, useState } from 'react';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import {
    ActivityAttributesWithUser,
    ActivityLevel,
} from '../../../../common/interfaces/ActivityAttributes';
import { ChevronDown, ChevronLeft, ChevronRight, Download, Settings } from 'lucide-react';
import ProfilePicture from '../../common/ProfilePicture';
import { useTranslation } from 'react-i18next';

function getActivityLevelColor(activityLevel: ActivityLevel) {
    switch (activityLevel) {
        case 'info':
            return 'bg-blue-500';
        case 'warning':
            return 'bg-yellow-600';
        case 'error':
            return 'bg-red-500';
        default:
            return 'bg-blue-500';
    }
}

function formatDate(timestamp: string | Date): string {
    const timestampDate = new Date(timestamp);
    if (isNaN(timestampDate.getTime())) {
        return timestamp instanceof Date ? timestamp.toISOString() : timestamp;
    }

    const date =
        timestampDate.getDate() < 10 ? `0${timestampDate.getDate()}` : timestampDate.getDate();
    const month =
        timestampDate.getMonth() < 10
            ? `0${timestampDate.getMonth() + 1}`
            : timestampDate.getMonth() + 1;
    const year = timestampDate.getFullYear();

    const hour =
        timestampDate.getHours() < 10 ? `0${timestampDate.getHours()}` : timestampDate.getHours();
    const minute =
        timestampDate.getMinutes() < 10
            ? `0${timestampDate.getMinutes()}`
            : timestampDate.getMinutes();
    const second =
        timestampDate.getSeconds() < 10
            ? `0${timestampDate.getSeconds()}`
            : timestampDate.getSeconds();

    return `${year}-${month}-${date} ${hour}:${minute}:${second}`;
}

const ActivityDisplay: FC<{
    activity: ActivityAttributesWithUser;
    isExpanded: boolean;
    onToggle: () => void;
}> = ({ activity, isExpanded, onToggle }) => {
    const { t } = useTranslation(['dashboard']);
    const contentRef = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState<string>('0px');

    useEffect(() => {
        if (contentRef.current) {
            setHeight(isExpanded ? `${contentRef.current.scrollHeight}px` : '0px');
        }
    }, [isExpanded]);

    return (
        <div className="card p-0 gap-0 settings-card-bg">
            <button
                className="flex items-center justify-between w-full hover:cursor-pointer py-3 px-4"
                onClick={onToggle}
            >
                <div className="flex items-center gap-3">
                    <span className={`badge ${getActivityLevelColor(activity.level)}`}>
                        {activity.level}
                    </span>
                    <span className="font-mono">{formatDate(activity.created_at)}</span>
                    <span>-</span>
                    <span>{activity.name}</span>
                </div>
                <div
                    className={`transition-transform duration-300 transform ${
                        isExpanded ? 'rotate-180' : 'rotate-0'
                    }`}
                >
                    <ChevronDown />
                </div>
            </button>

            <div
                ref={contentRef}
                style={{
                    maxHeight: height,
                    transition: 'max-height 0.3s ease',
                    overflow: 'hidden',
                }}
                className="px-4"
            >
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 pb-4">
                    <div className="grid gap-1.5">
                        <label className="text-sm text-muted-foreground">
                            {t('dashboard:user')}:
                        </label>
                        {activity.user_id && activity.user ? (
                            <div className="flex flex-row items-center gap-2">
                                <ProfilePicture
                                    profile_picture={`/api/v1/users/${activity.user.id}/profile-picture?ts=${new Date().getTime()}`}
                                    username={activity.user.username}
                                    height={8}
                                />
                                <span>{activity.user.username}</span>
                            </div>
                        ) : (
                            <div className="flex flex-row items-center gap-2">
                                <div
                                    className={`w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center`}
                                >
                                    <Settings className={`text-gray-600 w-4 h-4`} />
                                </div>
                                <span>{t('dashboard:system')}</span>
                            </div>
                        )}
                    </div>
                    <div className="grid gap-1.5">
                        <label className="text-sm text-muted-foreground">
                            {t('dashboard:overview')}:
                        </label>
                        <span>{activity.overview || '/'}</span>
                    </div>
                    <div className="grid gap-1.5">
                        <label className="text-sm text-muted-foreground">
                            {t('dashboard:type')}:
                        </label>
                        <span>{activity.type}</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

const ActivitySection = () => {
    const { t } = useTranslation(['dashboard']);
    const [expandedId, setExpandedId] = useState<number | null>(null);
    const [page, setPage] = useState(1);

    const limit = 10;
    const offset = (page - 1) * limit;

    const {
        data,
        isLoading,
        isError: activityFetchError,
    } = useApiQuery<{ activities: ActivityAttributesWithUser[]; total: number }>(
        ['activity', page],
        `/api/v1/activities?limit=${limit}&offset=${offset}`
    );

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:section_activity')}

                <a
                    className="btn-sm-secondary float-right"
                    href="/api/v1/activities/export"
                    download
                >
                    <Download />
                    <span>Download CSV</span>
                </a>
            </h2>
            {isLoading && <LoadingDisplay />}

            {!isLoading && (!data || activityFetchError) && (
                <ErrorDisplay
                    error={
                        typeof activityFetchError === 'string'
                            ? activityFetchError
                            : t('dashboard:error_loading_activities')
                    }
                />
            )}

            <div className="flex flex-col gap-3">
                {data &&
                    data.activities.map((activity) => (
                        <ActivityDisplay
                            key={activity.id}
                            activity={activity}
                            isExpanded={expandedId === activity.id}
                            onToggle={() => {
                                setExpandedId(expandedId === activity.id ? null : activity.id);
                            }}
                        />
                    ))}
            </div>
            <div className="flex flex-row justify-center gap-6 items-center py-6">
                <button
                    className="btn-ghost"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                >
                    <ChevronLeft />
                </button>
                <span>{page}</span>
                <button
                    className="btn-ghost"
                    disabled={page >= Math.ceil((data?.total || 0) / limit)}
                    onClick={() => setPage(page + 1)}
                >
                    <ChevronRight />
                </button>
            </div>
        </section>
    );
};

export default ActivitySection;
