import { DataTypes, Sequelize } from 'sequelize';

export function defineShelf(sequelize: Sequelize) {
    return sequelize.define(
        'Shelves',
        {
            id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
            name: { type: DataTypes.STRING, allowNull: false, unique: true },
            is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        },
        { timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' }
    );
}

export function defineShelfFolder(sequelize: Sequelize) {
    return sequelize.define(
        'ShelfFolders',
        {
            id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
            shelf_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'Shelves', key: 'id' },
                onDelete: 'CASCADE',
            },
            /** Absolute path of the folder on the server. */
            path: { type: DataTypes.STRING, allowNull: false, unique: true },
            /** Whether the folder was reachable the last time it was checked. */
            online: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
            last_checked_at: { type: DataTypes.DATE, allowNull: true },
        },
        { timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' }
    );
}

export function defineUserShelf(sequelize: Sequelize) {
    return sequelize.define(
        'UserShelves',
        {
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'Users', key: 'id' },
                onDelete: 'CASCADE',
            },
            shelf_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'Shelves', key: 'id' },
                onDelete: 'CASCADE',
            },
        },
        { timestamps: false }
    );
}
