import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../util/env.js";

const API_KEYS = (process.env.API_KEYS as string)
    .split(",")
    .map((key) => key.trim());

export function authenticateToken(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const authHeader = req.headers["authorization"];
    const bearerToken = authHeader?.startsWith("Bearer ")
        ? authHeader.split(" ")[1]
        : null;

    const cookieToken = (req as any).cookies?.token;

    const token = bearerToken || cookieToken;

    if (!token) {
        res.sendStatus(401);
        return;
    }

    if (API_KEYS.includes(token)) {
        (req as any).user = {
            apiKey: token,
            id: 0,
            username: "apikey",
            role: "admin",
        };
        next();
        return;
    }

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
        if (err) {
            res.sendStatus(403);
            return;
        }
        (req as any).user = user;
        next();
    });
}
