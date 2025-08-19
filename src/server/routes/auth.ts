import express from "express";
import { Users } from "../db/index.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { isProduction, JWT_SECRET } from "../util/env.js";
import logger from "../util/logging/logger.js";
import crypto from "crypto";

const authRouter = express.Router();

export function generateOpdsPassword(): string {
    return crypto.randomBytes(16).toString("hex");
}

authRouter.get("/login", async (req, res, next) => {
    try {
        if (req.cookies.token) {
            const decoded = jwt.verify(req.cookies.token, JWT_SECRET);
            if (decoded) return res.redirect("/");
        }

        const firstUser = await Users.findOne();
        if (!firstUser) return res.redirect("/register");

        next();
    } catch (error) {
        logger.error("Error in login route:", error);
        next(error);
    }
});

authRouter.post("/login", async (req, res) => {
    const { username, password } = req.body;

    try {
        if (!username || !password) {
            return res.status(400).json({
                error: "Username and password are required",
            });
        }

        const user = await Users.findOne({
            where: { username },
            attributes: [
                "id",
                "username",
                "password",
                "role",
                "profile_picture",
            ],
        });

        if (!user) {
            return res.status(401).json({ error: "Unknown user" });
        }

        const pwdMatch = await bcrypt.compare(
            password,
            user.getDataValue("password")
        );
        if (!pwdMatch) {
            return res.status(401).json({ error: "Invalid password" });
        }

        const token = jwt.sign(
            {
                id: user.getDataValue("id"),
                username: user.getDataValue("username"),
                role: user.getDataValue("role"),
                profile_picture: user.getDataValue("profile_picture"),
            },
            JWT_SECRET,
            { expiresIn: "30d" }
        );

        res.cookie("token", token, {
            httpOnly: true,
            secure: isProduction,
            sameSite: "lax",
            maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
        });

        return res.json({ message: "Login successful" });
    } catch (error) {
        logger.error("Login error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

authRouter.get("/logout", (req, res) => {
    res.clearCookie("token", {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
    });
    return res.redirect("/login");
});

// Register route should only work if there are no users yet to create first admin user
authRouter.post("/register", async (req, res) => {
    const firstUser = await Users.findOne();

    if (firstUser) {
        return res.status(400).json({ error: "A user already exists." });
    }

    const { username, password, repeatPassword } = req.body;

    if (!username || !password || !repeatPassword) {
        return res.status(400).json({ error: "All fields are required." });
    }

    if (password !== repeatPassword) {
        return res.status(400).json({ error: "Passwords do not match." });
    }

    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return res.status(400).json({
            error: "Username can only contain alphanumeric characters and underscores.",
        });
    }

    if (username.length < 1) {
        return res
            .status(400)
            .json({ error: "Username must be at least 1 character long." });
    }

    if (password.length < 3) {
        return res
            .status(400)
            .json({ error: "Password must be at least 3 characters long." });
    }

    const existingUser = await Users.findOne({ where: { username } });
    if (existingUser) {
        return res.status(400).json({ error: "Username already exists." });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        const opdsPassword = generateOpdsPassword();

        const newUser = await Users.create({
            username,
            password: hashedPassword,
            opds_password: opdsPassword,
            role: "admin",
        });

        return res.status(201).json({
            message: "User registered successfully.",
            user: {
                id: newUser.getDataValue("id"),
                username: newUser.getDataValue("username"),
            },
        });
    } catch (error) {
        logger.error("Error creating user:", error);
        return res.status(500).json({ error: "Internal server error." });
    }
});

export default authRouter;
