import type { Sequelize, ModelStatic, Model } from 'sequelize';

import { defineSeries } from './Series.js';
import { defineBook } from './Books.js';
import { defineUser } from './Users.js';
import { defineRefreshToken } from './RefreshTokens.js';
import { defineReadProgress } from './ReadProgress.js';
import { defineActivity } from './Activities.js';
import { defineServerSettings } from './ServerSettings.js';
import { defineApiKeys } from './ApiKeys.js';
import { defineSeriesTag, defineTag } from './Tags.js';
import { defineReadingList } from './ReadingList.js';
import { defineUserSettings } from './UserSettings.js';
import { defineWebhook, defineWebhookEvents } from './Webhooks.js';
import { defineShelf, defineShelfFolder, defineUserShelf } from './Shelves.js';

export type DbModels = {
    Series: ModelStatic<Model>;
    Books: ModelStatic<Model>;
    Users: ModelStatic<Model>;
    RefreshTokens: ModelStatic<Model>;
    ReadProgress: ModelStatic<Model>;
    Activities: ModelStatic<Model>;
    ServerSettings: ModelStatic<Model>;
    ApiKeys: ModelStatic<Model>;
    Tags: ModelStatic<Model>;
    SeriesTags: ModelStatic<Model>;
    ReadingLists: ModelStatic<Model>;
    UserSettings: ModelStatic<Model>;
    Webhooks: ModelStatic<Model>;
    WebhookEvents: ModelStatic<Model>;
    Shelves: ModelStatic<Model>;
    ShelfFolders: ModelStatic<Model>;
    UserShelves: ModelStatic<Model>;
};

export function initModels(sequelize: Sequelize): DbModels {
    const Shelves = defineShelf(sequelize);
    const ShelfFolders = defineShelfFolder(sequelize);
    const UserShelves = defineUserShelf(sequelize);
    const Series = defineSeries(sequelize);
    const Books = defineBook(sequelize);
    const Users = defineUser(sequelize);
    const RefreshTokens = defineRefreshToken(sequelize);
    const ReadProgress = defineReadProgress(sequelize);
    const Activities = defineActivity(sequelize);
    const ServerSettings = defineServerSettings(sequelize);
    const ApiKeys = defineApiKeys(sequelize);
    const Tags = defineTag(sequelize);
    const SeriesTags = defineSeriesTag(sequelize);
    const ReadingLists = defineReadingList(sequelize);
    const UserSettings = defineUserSettings(sequelize);
    const Webhooks = defineWebhook(sequelize);
    const WebhookEvents = defineWebhookEvents(sequelize);

    Series.hasMany(Books, { foreignKey: 'series_id', onDelete: 'CASCADE', onUpdate: 'CASCADE' });
    Books.belongsTo(Series, {
        foreignKey: 'series_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Users.hasMany(ReadProgress, {
        foreignKey: 'user_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    ReadProgress.belongsTo(Users, {
        foreignKey: 'user_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });

    Books.hasMany(ReadProgress, {
        foreignKey: 'book_id',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    });
    ReadProgress.belongsTo(Books, {
        foreignKey: 'book_id',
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

    Series.belongsToMany(Tags, {
        through: SeriesTags,
        foreignKey: 'series_id',
        otherKey: 'tag_id',
    });
    Tags.belongsToMany(Series, {
        through: SeriesTags,
        foreignKey: 'tag_id',
        otherKey: 'series_id',
    });

    Series.belongsToMany(Users, {
        through: ReadingLists,
        foreignKey: 'series_id',
        otherKey: 'user_id',
    });
    Users.belongsToMany(Series, {
        through: ReadingLists,
        foreignKey: 'user_id',
        otherKey: 'series_id',
    });

    ReadingLists.belongsTo(Series, { foreignKey: 'series_id' });
    ReadingLists.belongsTo(Users, { foreignKey: 'user_id' });
    Series.hasMany(ReadingLists, { foreignKey: 'series_id' });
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

    Shelves.hasMany(ShelfFolders, { foreignKey: 'shelf_id', as: 'folders', onDelete: 'CASCADE' });
    ShelfFolders.belongsTo(Shelves, { foreignKey: 'shelf_id', as: 'shelf' });

    ShelfFolders.hasMany(Series, { foreignKey: 'folder_id', onDelete: 'CASCADE' });
    Series.belongsTo(ShelfFolders, { foreignKey: 'folder_id', as: 'folder' });

    Users.belongsToMany(Shelves, {
        through: UserShelves,
        foreignKey: 'user_id',
        otherKey: 'shelf_id',
        as: 'shelves',
    });
    Shelves.belongsToMany(Users, {
        through: UserShelves,
        foreignKey: 'shelf_id',
        otherKey: 'user_id',
        as: 'users',
    });

    return {
        Shelves,
        ShelfFolders,
        UserShelves,
        Series,
        Books,
        Users,
        RefreshTokens,
        ReadProgress,
        Activities,
        Tags,
        SeriesTags,
        ServerSettings,
        ApiKeys,
        ReadingLists,
        UserSettings,
        Webhooks,
        WebhookEvents,
    };
}
