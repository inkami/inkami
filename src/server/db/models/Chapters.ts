import { DataTypes, Sequelize } from 'sequelize';
import { ChapterTypes } from '../../../common/interfaces/ChapterAttributes.js';

export function defineChapter(sequelize: Sequelize) {
    return sequelize.define(
        'Chapters',
        {
            id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
            manga_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'Mangas', key: 'id' },
            },
            volume_number: { type: DataTypes.INTEGER, allowNull: true },
            chapter_number: { type: DataTypes.INTEGER, allowNull: false },
            title: { type: DataTypes.STRING, allowNull: true },
            release_date: { type: DataTypes.DATE, allowNull: true },
            file_path: { type: DataTypes.STRING, allowNull: false },
            type: { type: DataTypes.ENUM, allowNull: false, values: ChapterTypes },
            total_pages: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
            cover_version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            indexes: [{ fields: ['manga_id', 'chapter_number'] }],
        }
    );
}
