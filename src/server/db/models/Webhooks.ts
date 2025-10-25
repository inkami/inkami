import { DataTypes, Sequelize } from 'sequelize';

export function defineWebhook(sequelize: Sequelize) {
    return sequelize.define(
        'Webhooks',
        {
            id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                autoIncrement: true,
            },
            name: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            url: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            secret: {
                type: DataTypes.STRING,
                allowNull: true,
            },
            service: {
                type: DataTypes.STRING,
                allowNull: false,
            },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            tableName: 'Webhooks',
        }
    );
}

export function defineWebhookEvents(sequelize: Sequelize) {
    return sequelize.define(
        'WebhookEvents',
        {
            webhook_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
            },
            event_type: {
                type: DataTypes.STRING,
                allowNull: false,
                primaryKey: true,
            },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            tableName: 'WebhookEvents',
            indexes: [{ fields: ['webhook_id'] }],
        }
    );
}
