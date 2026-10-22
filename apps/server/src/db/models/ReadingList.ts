import { DataTypes, Sequelize } from 'sequelize';

export function defineReadingList(sequelize: Sequelize) {
    return sequelize.define(
        'ReadingLists',
        {
            series_id: {
                type: DataTypes.STRING(12),
                allowNull: false,
                references: { model: 'Series', key: 'id' },
                onDelete: 'CASCADE',
            },
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'Users', key: 'id' },
                onDelete: 'CASCADE',
            },
            addedAt: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW,
            },
        },
        { timestamps: false }
    );
}
