import { DataTypes, Sequelize } from 'sequelize';

export function defineApiKeys(sequelize: Sequelize) {
    return sequelize.define(
        'ApiKeys',
        {
            id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                autoIncrement: true,
            },
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'Users', key: 'id' },
            },
            name: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            hashed_key: {
                type: DataTypes.STRING,
                allowNull: false,
            },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            tableName: 'ApiKeys',
            indexes: [{ unique: true, fields: ['hashed_key'] }],
        }
    );
}
