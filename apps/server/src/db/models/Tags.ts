import { DataTypes, Sequelize } from 'sequelize';
import { TagColors } from '@inkami/shared/interfaces/TagAttributes';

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

export function defineSeriesTag(sequelize: Sequelize) {
    return sequelize.define(
        'SeriesTags',
        {
            series_id: {
                type: DataTypes.STRING(12),
                allowNull: false,
                references: { model: 'Series', key: 'id' },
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
