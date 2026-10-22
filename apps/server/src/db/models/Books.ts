import { DataTypes, Sequelize } from 'sequelize';
import { BookFormats, BookKinds } from '@inkami/shared/interfaces/BookAttributes';

export function defineBook(sequelize: Sequelize) {
    return sequelize.define(
        'Books',
        {
            id: { type: DataTypes.STRING(12), primaryKey: true, unique: true },
            series_id: {
                type: DataTypes.STRING(12),
                allowNull: false,
                references: { model: 'Series', key: 'id' },
            },
            file_path: { type: DataTypes.STRING, allowNull: false },
            format: { type: DataTypes.ENUM, allowNull: false, values: BookFormats },
            kind: { type: DataTypes.ENUM, allowNull: false, values: BookKinds },
            volume_number: { type: DataTypes.FLOAT, allowNull: true },
            chapter_start: { type: DataTypes.FLOAT, allowNull: true },
            chapter_end: { type: DataTypes.FLOAT, allowNull: true },
            /** See computeSortKey in services/bookOrder.ts. */
            sort_key: { type: DataTypes.FLOAT, allowNull: false },
            title: { type: DataTypes.STRING, allowNull: true },
            release_date: { type: DataTypes.DATE, allowNull: true },
            total_pages: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
            cover_version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            indexes: [
                { fields: ['series_id', 'sort_key'] },
                { unique: true, fields: ['series_id', 'file_path'] },
            ],
        }
    );
}
