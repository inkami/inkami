import express from "express";
import ViteExpress from "vite-express";
import { config } from "dotenv";
config();
import "./db";
import logger from "./util/logging/logger.js";
import apiRouter from "./routes/api.js";
import { dataPath } from "./util/paths.js";
import opdsRouter from "./routes/opds/index.js";

const PORT = Number(process.env.PORT) || 3000;

const app = express();

app.use(express.json());

app.use("/data", express.static(dataPath), (req, res) => {
    res.status(404).send("File not found");
});

app.use("/api", apiRouter);

app.use("/opds", opdsRouter);

ViteExpress.listen(app, PORT, () =>
    logger.info(`Server is listening on port ${PORT}...`)
);
