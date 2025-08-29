export type ActivityLevel = 'info' | 'warning' | 'error';
export const ActivityLevels: ActivityLevel[] = ['info', 'warning', 'error'];

export type ActivityType =
    | 'ServerStart'
    | 'ServerRestart'
    | 'ServerStop'
    | 'AuthenticationFail'
    | 'FullScanStarted'
    | 'FullScanCompleted'
    | 'SettingsUpdated'
    | 'ApiKeyCreated'
    | 'MetaDataUpdated'
    | 'MetaDataDeleted'
    | 'UserCreated'
    | 'UserUpdated'
    | 'UserDeleted'
    | 'DeletedFirstPage';
export const ActivityTypes: ActivityType[] = [
    'ServerStart',
    'ServerRestart',
    'ServerStop',
    'AuthenticationFail',
    'FullScanStarted',
    'FullScanCompleted',
    'SettingsUpdated',
    'ApiKeyCreated',
    'MetaDataUpdated',
    'MetaDataDeleted',
    'UserCreated',
    'UserUpdated',
    'UserDeleted',
    'DeletedFirstPage',
];

export interface ActivityAttributes {
    id: number;
    user_id: number | null;
    level: ActivityLevel;
    name: string;
    overview: string | null;
    type: ActivityType;
    created_at: Date;
    updated_at: Date;
}
