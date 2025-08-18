import express from "express";
import ViteExpress from "vite-express";
import { PORT } from "./util/env.js";
import "./db";
import logger from "./util/logging/logger.js";
import apiRouter from "./routes/api.js";
import { dataPath } from "./util/paths.js";
import opdsRouter from "./routes/opds/index.js";
import authRouter from "./routes/auth.js";
import cookieParser from "cookie-parser";
import { authenticateToken } from "./middleware/authenticateToken.js";

const app = express();

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/data", authenticateToken, express.static(dataPath), (req, res) => {
    res.status(404).send("File not found");
});

app.use("/api", apiRouter);

app.use("/opds", opdsRouter);

app.use(authRouter);

ViteExpress.listen(app, PORT, () =>
    logger.info(`Server is listening on port ${PORT}...`)
);
