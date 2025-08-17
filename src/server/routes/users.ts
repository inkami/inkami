import express from "express";
import { authenticateToken } from "../middleware/authenticateToken.js";

const userRouter = express.Router();

userRouter.get("/me", authenticateToken, async (req, res) => {
    const user = (req as any).user;

    if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
    }

    const { id, username, role, profile_picture } = user;
    return res.json({ id, username, role, profile_picture });
});

export default userRouter;
