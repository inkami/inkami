import { DataTypes, Sequelize } from 'sequelize';
import {
    ContentRatings,
    MangaStatuses,
    ReadingDirections,
} from '../../../common/interfaces/MangaAttributes.js';

export function defineManga(sequelize: Sequelize) {
    return sequelize.define(
        'Mangas',
        {
            id: { type: DataTypes.STRING(12), primaryKey: true, unique: true },
            folder_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'ShelfFolders', key: 'id' },
            },
            /** Name of the manga's directory inside its shelf folder. */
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
            status: { type: DataTypes.ENUM, allowNull: true, values: MangaStatuses },
            language: { type: DataTypes.STRING, allowNull: true },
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
