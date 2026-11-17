import { DataTypes, Sequelize } from 'sequelize';
import {
    ContentRatings,
    SeriesStatuses,
    SeriesTypes,
    ReadingDirections,
} from '@inkami/shared/interfaces/SeriesAttributes';

export function defineSeries(sequelize: Sequelize) {
    return sequelize.define(
        'Series',
        {
            id: { type: DataTypes.STRING(12), primaryKey: true, unique: true },
            folder_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'ShelfFolders', key: 'id' },
            },
            /** Name of the series' directory inside its shelf folder. */
            title: { type: DataTypes.STRING, allowNull: false },
            display_title: { type: DataTypes.STRING, allowNull: true },
            alt_title: { type: DataTypes.STRING, allowNull: true },
            description: { type: DataTypes.TEXT, allowNull: true },
            tags: { type: DataTypes.STRING, allowNull: true },
            content_rating: { type: DataTypes.ENUM, allowNull: true, values: ContentRatings },
            nsfw: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
            cover: { type: DataTypes.STRING, allowNull: true },
            cover_version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
            author: { type: DataTypes.STRING, allowNull: true },
            artist: { type: DataTypes.STRING, allowNull: true },
            status: { type: DataTypes.ENUM, allowNull: true, values: SeriesStatuses },
            /** Manga, manhwa, novel, ... Only metadata: books decide how they're read. */
            type: { type: DataTypes.ENUM, allowNull: true, values: SeriesTypes },
            language: { type: DataTypes.STRING, allowNull: true },
            mangabaka_id: { type: DataTypes.STRING, allowNull: true },
            mangadex_id: { type: DataTypes.STRING, allowNull: true },
            anilist_id: { type: DataTypes.STRING, allowNull: true },
            mal_id: { type: DataTypes.STRING, allowNull: true },
            mangaupdates_id: { type: DataTypes.STRING, allowNull: true },
            kitsu_id: { type: DataTypes.STRING, allowNull: true },
            reading_direction: {
                type: DataTypes.ENUM,
                allowNull: true,
                values: ReadingDirections,
                defaultValue: 'rtl',
            },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            indexes: [{ unique: true, fields: ['folder_id', 'title'] }],
        }
    );
}
