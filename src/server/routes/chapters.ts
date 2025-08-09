import express from "express";
import { Chapters } from "../db/index.js";
import logger from "../util/logging/logger.js";

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        const chapters = await Chapters.findAll();
        res.json(chapters);
    } catch (error) {
        logger.error("Error fetching chapters:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

router.get("/:chapterId", async (req, res) => {
    try {
        const chapterId = req.params.chapterId;
        const chapter = await Chapters.findByPk(chapterId);
        if (!chapter) {
            return res.status(404).json({ error: "Chapter not found" });
        }
        res.json(chapter);
    } catch (error) {
        logger.error("Error fetching chapter:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

export default router;
