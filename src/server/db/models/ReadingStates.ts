import { DataTypes, Sequelize } from 'sequelize';

export function defineReadingState(sequelize: Sequelize) {
    return sequelize.define(
        'ReadingStates',
        {
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'Users', key: 'id' },
            },
            manga_id: {
                type: DataTypes.STRING(12),
                allowNull: false,
                primaryKey: true,
                references: { model: 'Mangas', key: 'id' },
            },
            last_read_chapter_id: {
                type: DataTypes.STRING(12),
                allowNull: true,
                references: { model: 'Chapters', key: 'id' },
            },
        },
        { timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' }
    );
}
