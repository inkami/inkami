import path from 'path';
import fs from 'fs';
import * as tar from 'tar';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import logger from '../util/logging/logger.js';
import crypto from 'crypto';
import { CONFIG_PATH } from '../util/env.js';
import cron, { type ScheduledTask } from 'node-cron';
import { createActivity } from './activities.js';
import { buildTitleLookupForFile } from './metadatafetcher/mangabakaTitleLookup.js';

const MANGABAKA_SQLITE_PATH = path.join(CONFIG_PATH, 'mangabaka.sqlite');
const MANGABAKA_DOWNLOAD_PATH = path.join(CONFIG_PATH, 'temp', 'mangabaka.sqlite.tar.gz');
const MANGABAKA_EXTRACT_PATH = path.join(CONFIG_PATH, 'temp', 'mangabaka');
const MANGABAKA_SHA1_URL = 'https://api.mangabaka.org/v1/database/series.sqlite.tar.gz.sha1';
const MANGABAKA_SQLITE_URL = 'https://api.mangabaka.org/v1/database/series.sqlite.tar.gz';

interface DownloadReporter {
    onDownloadProgress?: (phase: string, progress?: number) => void;
}

export class MangaBakaDownloadService {
    private static task?: ScheduledTask;
    private static isDownloading = false;
    private static downloadPromise?: Promise<void>;

    /**
     * Download the Mangabaka SQLite database, verify its integrity, and extract it
     */
    public static async downloadMangabakaSqlite(reporter?: DownloadReporter): Promise<void> {
        if (this.isDownloading) {
            logger.warn(
                'Mangabaka SQLite download is already in progress. Waiting for completion...'
            );
            if (this.downloadPromise) {
                await this.downloadPromise;
            }
            return;
        }

        this.isDownloading = true;

        this.downloadPromise = this._performDownload(reporter);

        try {
            await this.downloadPromise;
        } finally {
            this.isDownloading = false;
            this.downloadPromise = undefined;

            createActivity({
                level: 'info',
                type: 'MangabakaSQLiteDownloadCompleted',
                name: 'Completed downloading Mangabaka SQLite database',
            });
        }
    }

    private static async _performDownload(reporter?: DownloadReporter): Promise<void> {
        reporter?.onDownloadProgress?.('Retrieving database information', 0.1);

        const expectedHash = await this.getDumpSha1Hash();
        if (!expectedHash) {
            logger.error('Could not retrieve expected SHA1 hash for Mangabaka SQLite.');
            throw new Error('Could not retrieve expected SHA1 hash for Mangabaka SQLite.');
        }

        try {
            createActivity({
                level: 'info',
                type: 'MangabakaSQLiteDownloadStarted',
                name: 'Started downloading Mangabaka SQLite database',
            });

            logger.info('Starting download of Mangabaka SQLite...');
            reporter?.onDownloadProgress?.('Downloading Mangabaka database', 0.2);

            const response = await fetch(MANGABAKA_SQLITE_URL);
            if (!response.ok) {
                createActivity({
                    level: 'error',
                    type: 'MangabakaSQLiteDownloadFailed',
                    name: 'Failed downloading Mangabaka SQLite database',
                    overview: `Failed to download file: ${response.status} ${response.statusText}`,
                });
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
            reporter?.onDownloadProgress?.('Verifying database integrity', 0.7);

            const fileBuffer = fs.readFileSync(MANGABAKA_DOWNLOAD_PATH);
            const actualHash = crypto.createHash('sha1').update(fileBuffer).digest('hex');

            if (actualHash !== expectedHash) {
                createActivity({
                    level: 'error',
                    type: 'MangabakaSQLiteDownloadFailed',
                    name: 'Failed downloading Mangabaka SQLite database',
                    overview: 'Downloaded file hash does not match expected SHA1 hash.',
                });
                throw new Error('Downloaded file hash does not match expected SHA1 hash.');
            }

            logger.info('Mangabaka SQLite downloaded and verified successfully.');
            logger.info('Extracting Mangabaka SQLite...');
            reporter?.onDownloadProgress?.('Extracting database', 0.8);

            await tar.x({
                file: MANGABAKA_DOWNLOAD_PATH,
                cwd: MANGABAKA_EXTRACT_PATH,
            });

            logger.info('Mangabaka SQLite extracted successfully.');

            const extractedFilePath = path.join(MANGABAKA_EXTRACT_PATH, 'series.sqlite');

            if (!fs.existsSync(extractedFilePath)) {
                createActivity({
                    level: 'error',
                    type: 'MangabakaSQLiteDownloadFailed',
                    name: 'Failed extracting Mangabaka SQLite database',
                    overview: 'Extracted file series.sqlite not found in the archive.',
                });
                throw new Error('Extraction failed: series.sqlite not found');
            }

            reporter?.onDownloadProgress?.('Indexing database', 0.9);
            await buildTitleLookupForFile(extractedFilePath);

            fs.renameSync(extractedFilePath, MANGABAKA_SQLITE_PATH);
            reporter?.onDownloadProgress?.('Database ready', 1.0);

            if (fs.existsSync(MANGABAKA_DOWNLOAD_PATH)) fs.rmSync(MANGABAKA_DOWNLOAD_PATH);
            if (fs.existsSync(MANGABAKA_EXTRACT_PATH))
                fs.rmSync(MANGABAKA_EXTRACT_PATH, { recursive: true });
        } catch (error) {
            logger.error('Error downloading or extracting SQLite:', error);

            if (fs.existsSync(MANGABAKA_DOWNLOAD_PATH)) fs.rmSync(MANGABAKA_DOWNLOAD_PATH);
            if (fs.existsSync(MANGABAKA_EXTRACT_PATH))
                fs.rmSync(MANGABAKA_EXTRACT_PATH, { recursive: true });

            throw error;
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

    public static isSqliteAvailable(): boolean {
        return fs.existsSync(MANGABAKA_SQLITE_PATH);
    }

    /**
     * Start the scheduled task to download the Mangabaka SQLite weekly at 2:00 AM every Monday
     */
    public static startScheduledDownload(): void {
        if (this.task) {
            logger.warn(
                'Mangabaka SQLite download task could not be started: task is already running.'
            );
            return;
        }

        // Schedule the download to run weekly at 2:00 AM every Monday
        this.task = cron.schedule(
            '0 2 * * 1',
            async () => {
                logger.info('Running scheduled Mangabaka SQLite download...');

                if (this.isDownloading) {
                    logger.warn(
                        'Mangabaka SQLite download is already in progress. Skipping this run.'
                    );
                    return;
                }

                try {
                    await this.downloadMangabakaSqlite();
                } catch (error) {
                    logger.error('Scheduled Mangabaka SQLite download failed:', error);
                }
            },
            {
                timezone: 'UTC',
            }
        );

        this.task.start();
        logger.info(
            'Started scheduled Mangabaka SQLite download task to run weekly at 2:00 AM UTC every Monday.'
        );
    }

    /**
     * Stop the scheduled download task if running
     */
    public static stopScheduledDownload(): void {
        if (!this.task) {
            logger.warn('Mangabaka SQLite download task is not running.');
            return;
        }

        this.task.stop();
        this.task = undefined;
        logger.info('Stopped scheduled Mangabaka SQLite download task.');
    }
}
