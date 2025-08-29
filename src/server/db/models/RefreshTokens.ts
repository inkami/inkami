import { DataTypes, Sequelize } from 'sequelize';

export function defineRefreshToken(sequelize: Sequelize) {
    return sequelize.define(
        'RefreshTokens',
        {
            id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'Users', key: 'id' },
            },
            token_hash: { type: DataTypes.STRING, allowNull: false, unique: true },
            user_agent: { type: DataTypes.STRING, allowNull: false },
            ip: { type: DataTypes.STRING, allowNull: false },
            issued_at: { type: DataTypes.DATE, allowNull: false },
            expires_at: { type: DataTypes.DATE, allowNull: false },
            parent_id: {
                type: DataTypes.INTEGER,
                allowNull: true,
                references: { model: 'RefreshTokens', key: 'id' },
            },
            child_id: {
                type: DataTypes.INTEGER,
                allowNull: true,
                references: { model: 'RefreshTokens', key: 'id' },
            },
            consumed_at: { type: DataTypes.DATE, allowNull: true },
            revoked_at: { type: DataTypes.DATE, allowNull: true },
        },
        {
            timestamps: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            indexes: [{ unique: true, fields: ['token_hash'] }],
        }
    );
}
