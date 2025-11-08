import { DataTypes, Sequelize } from 'sequelize';
import { TagColors } from '../../../common/interfaces/TagAttributes.js';

export function defineTag(sequelize: Sequelize) {
    return sequelize.define(
        'Tags',
        {
            id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
            slug: { type: DataTypes.STRING, allowNull: false, unique: true },
            name: { type: DataTypes.STRING, allowNull: false },
            color: {
                type: DataTypes.ENUM,
                values: TagColors,
                allowNull: true,
                defaultValue: 'normal',
            },
        },
        { timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' }
    );
}

export function defineMangaTag(sequelize: Sequelize) {
    return sequelize.define(
        'MangaTags',
        {
            manga_id: {
                type: DataTypes.STRING(12),
                allowNull: false,
                references: { model: 'Mangas', key: 'id' },
                onDelete: 'CASCADE',
            },
            tag_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'Tags', key: 'id' },
                onDelete: 'CASCADE',
            },
        },
        { timestamps: false }
    );
}
