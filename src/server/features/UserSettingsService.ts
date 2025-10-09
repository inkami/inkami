import { db } from '../db/initDatabase.js';
import { jsTypeToDbType } from '../util/jsTypeToDbType.js';

export interface UserSettings {
    readerBgColor: string;
    readerGrayScale: boolean;
    readerContrast: number;
    readerBrightness: number;
    readerInvert: boolean;
}

const defaultUserSettings: UserSettings = {
    readerBgColor: 'transparent',
    readerGrayScale: false,
    readerContrast: 1,
    readerBrightness: 1,
    readerInvert: false,
};

export class UserSettingsService {
    public static async getUserSettings(userId: number): Promise<UserSettings> {
        const settings = await db.UserSettings.findAll({ where: { user_id: userId } });

        const settingsMap: Record<string, any> = {};
        for (const setting of settings) {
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

        return { ...defaultUserSettings, ...settingsMap } as UserSettings;
    }

    public static async updateUserSettings(
        userId: number,
        newSettings: Partial<UserSettings>
    ): Promise<UserSettings> {
        const existingSettings = await db.UserSettings.findAll({ where: { user_id: userId } });
        const existingSettingsMap: Record<string, any> = {};
        for (const setting of existingSettings) {
            existingSettingsMap[setting.getDataValue('key')] = setting;
        }

        for (const [key, value] of Object.entries(newSettings)) {
            const valueType = jsTypeToDbType(value);
            if (existingSettingsMap[key]) {
                await existingSettingsMap[key].update({ value, type: valueType });
            } else {
                await db.UserSettings.create({ user_id: userId, key, value, type: valueType });
            }
        }

        return this.getUserSettings(userId);
    }

    public static async getDefaultSettings(): Promise<UserSettings> {
        return defaultUserSettings;
    }
}
