import { db } from '../db/initDatabase.js';
import cache from '../util/cache.js';
import { MetadataProvider } from '../../common/interfaces/MetadataSevriceAttributes.js';
import { ServerTheme } from '../../common/interfaces/ServerTheme.js';

export interface ServerSettings {
    concurrencyLimit: number;
    saveChapterCoversSeparately: boolean;
    convertUnsupportedToCbz: boolean;
    deleteOriginalAfterConversion: boolean;
    renameZipToCbz: boolean;
    skipImageValidationDuringScan?: boolean;
    metadataFetchConcurrency?: number;
    allowUserRegistration: boolean;
    createOptimisedMangaCovers: boolean;
    metadataProviders: MetadataProvider[];
    theme?: ServerTheme;
}

export const defaultSettings: ServerSettings = {
    concurrencyLimit: 12,
    saveChapterCoversSeparately: true,
    convertUnsupportedToCbz: false,
    deleteOriginalAfterConversion: false,
    renameZipToCbz: false,
    skipImageValidationDuringScan: true,
    metadataFetchConcurrency: 5,
    allowUserRegistration: false,
    createOptimisedMangaCovers: true,
    metadataProviders: ['mangabaka-local', 'mangabaka-api', 'mangadex'],
    theme: undefined,
};

export const fetchServerSettings = async (): Promise<ServerSettings> => {
    const cacheKey = 'server-settings';
    const cachedSettings = (await cache.get(cacheKey)) as ServerSettings | null;
    if (cachedSettings) return cachedSettings;

    const settingsRaw = await db.ServerSettings.findAll();

    const settingsMap: Record<string, any> = {};
    for (const setting of settingsRaw) {
        let parsedValue = setting.getDataValue('value');

        switch (setting.getDataValue('type')) {
            case 'number':
                parsedValue = Number(setting.getDataValue('value'));
                break;
            case 'boolean':
                parsedValue = Boolean(setting.getDataValue('value'));
                break;
            case 'json':
                parsedValue =
                    typeof setting.getDataValue('value') === 'string'
                        ? JSON.parse(setting.getDataValue('value'))
                        : setting.getDataValue('value');
                break;
            case 'string':
            default:
                parsedValue = String(setting.getDataValue('value'));
                break;
        }

        settingsMap[setting.getDataValue('key')] = parsedValue;
    }

    const settings: ServerSettings = {
        ...defaultSettings,
        ...settingsMap,
    };

    cache.set(cacheKey, settings);
    return settings;
};

export const setServerSetting = async (key: keyof ServerSettings, value: any): Promise<void> => {
    await db.ServerSettings.upsert({
        key,
        value: typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value),
        type:
            typeof value === 'number'
                ? 'number'
                : typeof value === 'boolean'
                  ? 'boolean'
                  : typeof value === 'object'
                    ? 'json'
                    : 'string',
    });

    const cacheKey = 'server-settings';
    cache.del(cacheKey);
};
