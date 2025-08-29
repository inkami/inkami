import { DataTypes, Sequelize } from 'sequelize';
import logger from '../util/logging/logger.js';
import { dbPath } from '../util/paths.js';
import { UserRoles } from '../../common/interfaces/UserAttributes.js';
import { ContentRatings, MangaStatuses } from '../../common/interfaces/MangaAttributes.js';
import { ChapterTypes } from '../../common/interfaces/ChapterAttributes.js';

export const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: dbPath,
    logging: (msg) => logger.debug(`[DB] ${msg}`),
});

export const Mangas = sequelize.define(
    'Mangas',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        title: {
            // title is not changeable. It is the name of the folder
            type: DataTypes.STRING,
            allowNull: false,
        },
        display_title: {
            // This title can be changed and is used for display purposes
            type: DataTypes.STRING,
            allowNull: true,
        },
        alt_title: {
            // Alternative titles for the manga, can be used for searching
            type: DataTypes.STRING,
            allowNull: true,
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        tags: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        content_rating: {
            type: DataTypes.ENUM,
            allowNull: true,
            values: ContentRatings,
        },
        nsfw: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        cover: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        author: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        artist: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        status: {
            type: DataTypes.ENUM,
            allowNull: true,
            values: MangaStatuses,
        },
        language: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        reading_direction: {
            type: DataTypes.ENUM,
            allowNull: true,
            values: ['ltr', 'rtl'],
            defaultValue: 'rtl',
        },
    },
    { timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' }
);

export const Chapters = sequelize.define(
    'Chapters',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        manga_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: 'Mangas',
                key: 'id',
            },
        },
        volume_number: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        chapter_number: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        title: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        release_date: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        file_path: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        type: {
            type: DataTypes.ENUM,
            allowNull: false,
            values: ChapterTypes,
        },
        total_pages: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
    },
    {
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        indexes: [
            {
                fields: ['manga_id', 'chapter_number'],
            },
        ],
    }
);

export const Users = sequelize.define(
    'Users',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        username: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
        },
        profile_picture: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        // hashed password
        password: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        // hashed password for OPDS access
        opds_password: {
            type: DataTypes.STRING,
            allowNull: true,
        },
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
    {
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at',
    }
);

export const RefreshTokens = sequelize.define(
    'RefreshTokens',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: 'Users',
                key: 'id',
            },
        },
        token_hash: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
        },
        user_agent: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        ip: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        issued_at: {
            type: DataTypes.DATE,
            allowNull: false,
        },
        expires_at: {
            type: DataTypes.DATE,
            allowNull: false,
        },
        parent_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'RefreshTokens',
                key: 'id',
            },
        },
        child_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'RefreshTokens',
                key: 'id',
            },
        },
        consumed_at: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        revoked_at: {
            type: DataTypes.DATE,
            allowNull: true,
        },
    },
    {
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        indexes: [
            {
                unique: true,
                fields: ['token_hash'],
            },
        ],
    }
);

export const ReadingStates = sequelize.define(
    'ReadingStates',
    {
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            primaryKey: true,
            references: {
                model: 'Users',
                key: 'id',
            },
        },
        manga_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            primaryKey: true,
            references: {
                model: 'Mangas',
                key: 'id',
            },
        },
        last_read_chapter_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'Chapters',
                key: 'id',
            },
        },
    },
    { timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' }
);

export const ChapterProgress = sequelize.define(
    'ChapterProgress',
    {
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            primaryKey: true,
            references: { model: 'Users', key: 'id' },
        },
        chapter_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            primaryKey: true,
            references: { model: 'Chapters', key: 'id' },
        },
        current_page: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
    },
    {
        tableName: 'ChapterProgress',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at',
    }
);

Mangas.hasMany(Chapters, {
    foreignKey: 'manga_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});
Chapters.belongsTo(Mangas, {
    foreignKey: 'manga_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});

Users.hasMany(ReadingStates, {
    foreignKey: 'user_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});
ReadingStates.belongsTo(Users, {
    foreignKey: 'user_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});

Mangas.hasMany(ReadingStates, {
    foreignKey: 'manga_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});
ReadingStates.belongsTo(Mangas, {
    foreignKey: 'manga_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});

Chapters.hasMany(ReadingStates, {
    foreignKey: 'last_read_chapter_id',
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
});
ReadingStates.belongsTo(Chapters, {
    foreignKey: 'last_read_chapter_id',
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
});

Users.hasMany(ChapterProgress, {
    foreignKey: 'user_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});
ChapterProgress.belongsTo(Users, {
    foreignKey: 'user_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});

Chapters.hasMany(ChapterProgress, {
    foreignKey: 'chapter_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});
ChapterProgress.belongsTo(Chapters, {
    foreignKey: 'chapter_id',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});

try {
    await sequelize.authenticate();
    logger.info('Connection has been established successfully.');
} catch (error) {
    logger.error('Unable to connect to the database:', error);
}

sequelize.sync({ alter: false }).then(() => {
    logger.info('Tables created or updated.');
});
