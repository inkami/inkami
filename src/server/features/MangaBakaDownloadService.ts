import path from 'path';
import fs from 'fs';
import * as tar from 'tar';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import logger from '../util/logging/logger.js';
import crypto from 'crypto';
import { CONFIG_PATH } from '../util/env.js';

const MANGABAKA_SQLITE_PATH = path.join(CONFIG_PATH, 'mangabaka.sqlite');
const MANGABAKA_DOWNLOAD_PATH = path.join(CONFIG_PATH, 'temp', 'mangabaka.sqlite.tar.gz');
const MANGABAKA_EXTRACT_PATH = path.join(CONFIG_PATH, 'temp', 'mangabaka');
const MANGABAKA_SHA1_URL = 'https://api.mangabaka.dev/v1/database/series.sqlite.tar.gz.sha1';
const MANGABAKA_SQLITE_URL = 'https://api.mangabaka.dev/v1/database/series.sqlite.tar.gz';

export class MangaBakaDownloadService {
    public static async downloadMangabakaSqlite(): Promise<void> {
        const expectedHash = await this.getDumpSha1Hash();
        if (!expectedHash) {
            logger.error('Could not retrieve expected SHA1 hash for Mangabaka SQLite.');
            return;
        }

        try {
            logger.info('Starting download of Mangabaka SQLite...');

            const response = await fetch(MANGABAKA_SQLITE_URL);
            if (!response.ok) {
                throw new Error(
                    `Failed to download file: ${response.status} ${response.statusText}`
                );
            }

            fs.mkdirSync(MANGABAKA_EXTRACT_PATH, { recursive: true });
            fs.mkdirSync(path.dirname(MANGABAKA_DOWNLOAD_PATH), { recursive: true });

            const fileStream = fs.createWriteStream(MANGABAKA_DOWNLOAD_PATH);
            const nodeReadable = Readable.fromWeb(response.body as any);
            await pipeline(nodeReadable, fileStream);
            fileStream.close();

            logger.info('Download completed.');
            logger.info('Verifying Mangabaka SQLite integrity...');

            const fileBuffer = fs.readFileSync(MANGABAKA_DOWNLOAD_PATH);
            const actualHash = crypto.createHash('sha1').update(fileBuffer).digest('hex');

            if (actualHash !== expectedHash) {
                throw new Error('Downloaded file hash does not match expected SHA1 hash.');
            }

            logger.info('Mangabaka SQLite downloaded and verified successfully.');
            logger.info('Extracting Mangabaka SQLite...');

            await tar.x({
                file: MANGABAKA_DOWNLOAD_PATH,
                cwd: MANGABAKA_EXTRACT_PATH,
            });

            logger.info('Mangabaka SQLite extracted successfully.');

            const extractedFilePath = path.join(MANGABAKA_EXTRACT_PATH, 'series.sqlite');

            if (!fs.existsSync(extractedFilePath)) {
                throw new Error('Extraction failed: series.sqlite not found');
            }

            fs.renameSync(extractedFilePath, MANGABAKA_SQLITE_PATH);

            if (fs.existsSync(MANGABAKA_DOWNLOAD_PATH)) fs.rmSync(MANGABAKA_DOWNLOAD_PATH);
            if (fs.existsSync(MANGABAKA_EXTRACT_PATH))
                fs.rmSync(MANGABAKA_EXTRACT_PATH, { recursive: true });
        } catch (error) {
            logger.error('Error downloading or extracting SQLite:', error);

            if (fs.existsSync(MANGABAKA_DOWNLOAD_PATH)) fs.rmSync(MANGABAKA_DOWNLOAD_PATH);
            if (fs.existsSync(MANGABAKA_EXTRACT_PATH))
                fs.rmSync(MANGABAKA_EXTRACT_PATH, { recursive: true });
        }
    }

    private static async getDumpSha1Hash(): Promise<string | null> {
        try {
            const response = await fetch(MANGABAKA_SHA1_URL);

            if (!response.ok) {
                logger.error(`Failed to fetch SHA1: ${response.status} ${response.statusText}`);
                return null;
            }

            const text = await response.text();

            const hash = text.split(/\s+/)[0];
            return hash;
        } catch (error) {
            logger.error('Error fetching SHA1:', error);
            return null;
        }
    }

    public static getSqlitePath(): string {
        return MANGABAKA_SQLITE_PATH;
    }
}
