import express from "express";
import scanRouter from "./scan.js";
import mangaRouter from "./mangas.js";
import chaptersRouter from "./chapters.js";

const router = express.Router();

router.get("/status", (req, res) => {
    res.json({ status: "ok" });
});

router.use("/scans", scanRouter);
router.use("/mangas", mangaRouter);
router.use("/chapters", chaptersRouter);

router.use((req, res) => {
    res.status(404).json({
        error: "Not Found",
        message: "The requested resource does not exist.",
    });
});

export default router;
