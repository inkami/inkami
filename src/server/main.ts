import express from "express";
import ViteExpress from "vite-express";
import { config } from "dotenv";
config();
import "./db";
import logger from "./util/logging/logger.js";
import apiRouter from "./routes/api.js";

const PORT = Number(process.env.PORT) || 3000;

const app = express();

app.use(express.json());

app.use("/api", apiRouter);

ViteExpress.listen(app, PORT, () =>
    logger.info(`Server is listening on port ${PORT}...`)
);
