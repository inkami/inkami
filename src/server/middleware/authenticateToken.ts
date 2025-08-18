import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../util/env.js";
import { Users } from "../db/index.js";
import crypto from "crypto";

const API_KEYS = (process.env.API_KEYS as string)
    .split(",")
    .map((key) => key.trim());

function verifyJwtAsync(token: string, secret: string): Promise<any> {
    return new Promise((resolve, reject) => {
        jwt.verify(token, secret, (err, decoded) => {
            if (err) return reject(err);
            resolve(decoded);
        });
    });
}

async function validateOpdsUser(username: string, password: string) {
    const user = await Users.findOne({
        where: { username },
        attributes: ["id", "username", "role", "opds_password"],
    });

    if (!user) return null;

    const storedPassword = user.getDataValue("opds_password");

    const passwordsMatch = crypto.timingSafeEqual(
        Buffer.from(password),
        Buffer.from(storedPassword)
    );

    if (!passwordsMatch) return null;

    return {
        id: user.getDataValue("id"),
        username: user.getDataValue("username"),
        role: user.getDataValue("role"),
    };
}

export function authenticate(allowBasicAuth: boolean = false) {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            const authHeader = req.headers["authorization"];
            const bearerToken = authHeader?.startsWith("Bearer ")
                ? authHeader.split(" ")[1]
                : null;

            const cookieToken = (req as any).cookies?.token;
            const token = bearerToken || cookieToken;

            console.log(
                `Authentication attempt with token: ${
                    token ? token.substring(0, 10) + "..." : "none"
                }`
            );

            // API Key authentication
            if (token && API_KEYS.includes(token)) {
                (req as any).user = {
                    apiKey: token,
                    id: 0,
                    username: "apikey",
                    role: "admin",
                };
                return next();
            }

            // JWT authentication
            if (token) {
                try {
                    const decoded = await verifyJwtAsync(token, JWT_SECRET);
                    (req as any).user = decoded;
                    return next();
                } catch {
                    return res.sendStatus(403);
                }
            }

            // Basic authentication for OPDS
            if (allowBasicAuth && authHeader?.startsWith("Basic ")) {
                const base64Credentials = authHeader.split(" ")[1];
                const credentials = Buffer.from(
                    base64Credentials,
                    "base64"
                ).toString("ascii");
                const [username, password] = credentials.split(":");

                console.log(`Basic auth attempt for user: ${username}`);

                const user = await validateOpdsUser(username, password);

                if (!user) {
                    res.setHeader("WWW-Authenticate", 'Basic realm="OPDS"');
                    return res.sendStatus(401);
                }

                (req as any).user = user;
                return next();
            }

            return res.sendStatus(401);
        } catch (err) {
            console.error("Authentication error:", err);
            return res.status(500).json({ error: "Internal Server Error" });
        }
    };
}
