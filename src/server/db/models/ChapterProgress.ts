import { DataTypes, Sequelize } from 'sequelize';

export function defineChapterProgress(sequelize: Sequelize) {
    return sequelize.define(
        'ChapterProgress',
        {
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'Users', key: 'id' },
            },
            chapter_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'Chapters', key: 'id' },
            },
            current_page: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            tableName: 'ChapterProgress',
        }
    );
}
