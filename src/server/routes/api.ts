import express from "express";
import scanRouter from "./scan.js";

const router = express.Router();

router.get("/status", (req, res) => {
    res.json({ status: "ok" });
});

router.use("/scans", scanRouter);

router.use((req, res) => {
    res.status(404).json({
        error: "Not Found",
        message: "The requested resource does not exist.",
    });
});

export default router;
