import { DataTypes, Sequelize } from 'sequelize';

export function defineServerSettings(sequelize: Sequelize) {
    return sequelize.define(
        'ServerSettings',
        {
            key: {
                type: DataTypes.STRING,
                allowNull: false,
                primaryKey: true,
            },
            value: {
                type: DataTypes.JSONB,
                allowNull: false,
            },
            type: {
                type: DataTypes.STRING,
                allowNull: false,
                defaultValue: 'string',
                values: ['string', 'number', 'boolean', 'json'],
            },
            created_at: { type: DataTypes.DATE, allowNull: false },
            updated_at: { type: DataTypes.DATE, allowNull: false },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
        }
    );
}
