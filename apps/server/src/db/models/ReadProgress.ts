import { DataTypes, Sequelize } from 'sequelize';

export function defineReadProgress(sequelize: Sequelize) {
    return sequelize.define(
        'ReadProgress',
        {
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'Users', key: 'id' },
            },
            book_id: {
                type: DataTypes.STRING(12),
                allowNull: false,
                primaryKey: true,
                references: { model: 'Books', key: 'id' },
            },
            /** Last page read, for image based formats. */
            page: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 0 },
            /** Format specific position, like an EPUB locator. */
            locator: { type: DataTypes.TEXT, allowNull: true },
            /** 0–1, how much of the book has been read. */
            progression: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
            completed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            tableName: 'ReadProgress',
        }
    );
}
