import { DataTypes, Sequelize } from 'sequelize';
import { ActivityLevels } from '../../../common/interfaces/ActivityAttributes.js';

export function defineActivity(sequelize: Sequelize) {
    return sequelize.define(
        'Activities',
        {
            id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                autoIncrement: true,
            },
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: true,
                references: { model: 'Users', key: 'id' },
            },
            level: {
                type: DataTypes.STRING,
                allowNull: false,
                defaultValue: 'info',
                values: ActivityLevels,
            },
            name: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            overview: {
                type: DataTypes.STRING,
                allowNull: true,
            },
            type: {
                type: DataTypes.STRING,
                allowNull: false,
            },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            tableName: 'Activities',
            indexes: [{ fields: ['created_at'] }],
        }
    );
}
