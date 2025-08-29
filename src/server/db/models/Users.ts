import { DataTypes, Sequelize } from 'sequelize';
import { UserRoles } from '../../../common/interfaces/UserAttributes.js';
import { ContentRatings } from '../../../common/interfaces/MangaAttributes.js';

export function defineUser(sequelize: Sequelize) {
    return sequelize.define(
        'Users',
        {
            id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
            username: { type: DataTypes.STRING, allowNull: false, unique: true },
            profile_picture: { type: DataTypes.STRING, allowNull: true },
            password: { type: DataTypes.STRING, allowNull: false },
            opds_password: { type: DataTypes.STRING, allowNull: true },
            role: {
                type: DataTypes.ENUM,
                allowNull: false,
                values: UserRoles,
                defaultValue: 'user',
            },
            max_content_rating: {
                type: DataTypes.ENUM,
                allowNull: false,
                values: ContentRatings,
                defaultValue: 'pornographic',
            },
        },
        { timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' }
    );
}
