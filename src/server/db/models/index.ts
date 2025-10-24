import type { Sequelize, ModelStatic, Model } from 'sequelize';

import { defineManga } from './Mangas.js';
import { defineChapter } from './Chapters.js';
import { defineUser } from './Users.js';
import { defineRefreshToken } from './RefreshTokens.js';
import { defineReadingState } from './ReadingStates.js';
import { defineChapterProgress } from './ChapterProgress.js';
import { defineActivity } from './Activities.js';
import { defineServerSettings } from './ServerSettings.js';
import { defineApiKeys } from './ApiKeys.js';
import { defineMangaTag, defineTag } from './Tags.js';
import { defineReadingList } from './ReadingList.js';
import { defineUserSettings } from './UserSettings.js';
import { defineWebhook, defineWebhookEvents } from './Webhooks.js';

export type DbModels = {
    Mangas: ModelStatic<Model>;
    Chapters: ModelStatic<Model>;
    Users: ModelStatic<Model>;
    RefreshTokens: ModelStatic<Model>;
    ReadingStates: ModelStatic<Model>;
    ChapterProgress: ModelStatic<Model>;
    Activities: ModelStatic<Model>;
    ServerSettings: ModelStatic<Model>;
    ApiKeys: ModelStatic<Model>;
    Tags: ModelStatic<Model>;
    MangaTags: ModelStatic<Model>;
    ReadingLists: ModelStatic<Model>;
    UserSettings: ModelStatic<Model>;
    Webhooks: ModelStatic<Model>;
    WebhookEvents: ModelStatic<Model>;
};

export function initModels(sequelize: Sequelize): DbModels {
    const Mangas = defineManga(sequelize);
    const Chapters = defineChapter(sequelize);
    const Users = defineUser(sequelize);
    const RefreshTokens = defineRefreshToken(sequelize);
    const ReadingStates = defineReadingState(sequelize);
    const ChapterProgress = defineChapterProgress(sequelize);
    const Activities = defineActivity(sequelize);
    const ServerSettings = defineServerSettings(sequelize);
    const ApiKeys = defineApiKeys(sequelize);
    const Tags = defineTag(sequelize);
    const MangaTags = defineMangaTag(sequelize);
    const ReadingLists = defineReadingList(sequelize);
    const UserSettings = defineUserSettings(sequelize);
    const Webhooks = defineWebhook(sequelize);
    const WebhookEvents = defineWebhookEvents(sequelize);

    Mangas.hasMany(Chapters, { foreignKey: 'manga_id', onDelete: 'CASCADE', onUpdate: 'CASCADE' });
    Chapters.belongsTo(Mangas, {
        foreignKey: 'manga_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Users.hasMany(ReadingStates, {
        foreignKey: 'user_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    ReadingStates.belongsTo(Users, {
        foreignKey: 'user_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Mangas.hasMany(ReadingStates, {
        foreignKey: 'manga_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    ReadingStates.belongsTo(Mangas, {
        foreignKey: 'manga_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Chapters.hasMany(ReadingStates, {
        foreignKey: 'last_read_chapter_id',
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
    });
    ReadingStates.belongsTo(Chapters, {
        foreignKey: 'last_read_chapter_id',
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
    });

    Users.hasMany(ChapterProgress, {
        foreignKey: 'user_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    ChapterProgress.belongsTo(Users, {
        foreignKey: 'user_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Chapters.hasMany(ChapterProgress, {
        foreignKey: 'chapter_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    ChapterProgress.belongsTo(Chapters, {
        foreignKey: 'chapter_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Activities.belongsTo(Users, {
        foreignKey: { name: 'user_id', allowNull: true },
        as: 'user',
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
    });
    Users.hasMany(Activities, {
        foreignKey: 'user_id',
        as: 'activities',
    });

    Users.hasMany(RefreshTokens, {
        foreignKey: { name: 'user_id', allowNull: false },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    RefreshTokens.belongsTo(Users, {
        foreignKey: { name: 'user_id', allowNull: false },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    ApiKeys.belongsTo(Users, {
        foreignKey: { name: 'user_id', allowNull: false },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    Users.hasMany(ApiKeys, {
        foreignKey: { name: 'user_id', allowNull: false },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Mangas.belongsToMany(Tags, { through: MangaTags, foreignKey: 'manga_id', otherKey: 'tag_id' });
    Tags.belongsToMany(Mangas, { through: MangaTags, foreignKey: 'tag_id', otherKey: 'manga_id' });

    Mangas.belongsToMany(Users, {
        through: ReadingLists,
        foreignKey: 'manga_id',
        otherKey: 'user_id',
    });
    Users.belongsToMany(Mangas, {
        through: ReadingLists,
        foreignKey: 'user_id',
        otherKey: 'manga_id',
    });

    ReadingLists.belongsTo(Mangas, { foreignKey: 'manga_id' });
    ReadingLists.belongsTo(Users, { foreignKey: 'user_id' });
    Mangas.hasMany(ReadingLists, { foreignKey: 'manga_id' });
    Users.hasMany(ReadingLists, { foreignKey: 'user_id' });

    UserSettings.belongsTo(Users, { foreignKey: 'user_id' });
    Users.hasMany(UserSettings, { foreignKey: 'user_id' });

    Webhooks.hasMany(WebhookEvents, {
        foreignKey: 'webhook_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    WebhookEvents.belongsTo(Webhooks, {
        foreignKey: 'webhook_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    return {
        Mangas,
        Chapters,
        Users,
        RefreshTokens,
        ReadingStates,
        ChapterProgress,
        Activities,
        Tags,
        MangaTags,
        ServerSettings,
        ApiKeys,
        ReadingLists,
        UserSettings,
        Webhooks,
        WebhookEvents,
    };
}
