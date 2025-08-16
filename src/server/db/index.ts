import { DataTypes, Sequelize } from "sequelize";
import logger from "../util/logging/logger.js";
import { dbPath } from "../util/paths.js";

export const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: dbPath,
    logging: (msg) => logger.debug(`[DB] ${msg}`),
});

export const Mangas = sequelize.define(
    "Mangas",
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
            values: ["safe", "suggestive", "erotica", "pornographic"],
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
            values: ["ongoing", "completed", "hiatus", "cancelled"],
        },
        language: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        reading_direction: {
            type: DataTypes.ENUM,
            allowNull: true,
            values: ["ltr", "rtl"],
            defaultValue: "rtl",
        },
    },
    { timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);

export const Chapters = sequelize.define(
    "Chapters",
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
                model: "Mangas",
                key: "id",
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
            values: ["cbz", "cbr", "folder"],
        },
        total_pages: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
    },
    {
        timestamps: true,
        createdAt: "created_at",
        updatedAt: "updated_at",
        indexes: [
            {
                fields: ["chapter_number"],
            },
        ],
    }
);

export const Users = sequelize.define(
    "Users",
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
            values: ["admin", "user"],
            defaultValue: "user",
        },
        max_content_rating: {
            type: DataTypes.ENUM,
            allowNull: false,
            values: ["safe", "suggestive", "erotica", "pornographic"],
            defaultValue: "pornographic",
        },
    },
    {
        timestamps: true,
        createdAt: "created_at",
        updatedAt: "updated_at",
    }
);

Mangas.hasMany(Chapters, { foreignKey: "manga_id" });
Chapters.belongsTo(Mangas, { foreignKey: "manga_id" });

try {
    await sequelize.authenticate();
    logger.info("Connection has been established successfully.");
} catch (error) {
    logger.error("Unable to connect to the database:", error);
}

sequelize.sync({ alter: false }).then(() => {
    logger.info("Tables created or updated.");
});
