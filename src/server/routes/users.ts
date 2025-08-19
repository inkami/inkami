import express, { Request, Response } from "express";
import { authenticate } from "../middleware/authenticateToken.js";
import logger from "../util/logging/logger.js";

const userRouter = express.Router();

userRouter.use(authenticate());

userRouter.get("/me", authenticate(), async (req: Request, res: Response) => {
    const user = (req as any).user;

    if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
    }

    let { id, username, role, profile_picture } = user;
    if (!profile_picture) profile_picture = null;
    return res.json({ id, username, role, profile_picture });
});

export default userRouter;
