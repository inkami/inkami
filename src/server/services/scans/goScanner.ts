import { ChildProcess, spawn } from 'child_process';
import fs from 'fs';
import http from 'http';
import path from 'path';
import readline from 'readline';
import logger from '../../util/logging/logger.js';
import { DISABLE_GO_SCANNER, SCANNER_BINARY, SCANNER_PORT, SCANNER_URL } from '../../util/env.js';
import { coversPath, rootPath } from '../../util/paths.js';
import { ScanReporter } from '../../../common/interfaces/Jobs.js';
import { ScannedChapterType, ScannedLibrary } from '../../../common/interfaces/Scans.js';
import { countPagesInCbr } from './fastArchiveCounter.js';

const HEALTH_TIMEOUT_MS = 10_000;

/** Directory the Go scanner caches pre-rendered chapter covers in, keyed by manga/chapter name. */
export const scannerCoversCachePath = path.join(coversPath, 'scanner');

let scannerProcess: ChildProcess | null = null;
let scannerUrl: string | null = null;

/**
 * Starts the Go scanner, or connects to an external one if SCANNER_URL is set.
 * If neither is possible the built-in TypeScript scanner is used instead.
 */
export async function startGoScanner(): Promise<void> {
    if (DISABLE_GO_SCANNER) {
        logger.info('Go scanner disabled, using built-in scanner.');
        return;
    }

    if (SCANNER_URL) {
        const url = SCANNER_URL.replace(/\/+$/, '');
        if (await waitForHealthy(url)) {
            scannerUrl = url;
            logger.info(`Using external Go scanner at ${url}.`);
        } else {
            logger.warn(`Go scanner at ${url} is not reachable, using built-in scanner.`);
        }
        return;
    }

    const binary = SCANNER_BINARY || path.join(rootPath, 'scanner', 'bin', 'scanner');
    if (!fs.existsSync(binary)) {
        logger.info(`Go scanner binary not found at ${binary}, using built-in scanner.`);
        return;
    }

    const child = spawn(binary, [], {
        env: { ...process.env, HOST: '127.0.0.1', PORT: String(SCANNER_PORT) },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    scannerProcess = child;

    for (const stream of [child.stdout, child.stderr]) {
        readline
            .createInterface({ input: stream! })
            .on('line', (line) => logger.debug(`[scanner] ${line}`));
    }

    child.on('error', (err) => {
        logger.error('Failed to start Go scanner:', err);
    });
    child.on('exit', (code, signal) => {
        if (scannerProcess === child) {
            logger.warn(
                `Go scanner exited (code ${code}, signal ${signal}), falling back to built-in scanner.`
            );
            scannerProcess = null;
            scannerUrl = null;
        }
    });

    const url = `http://127.0.0.1:${SCANNER_PORT}`;
    if (await waitForHealthy(url)) {
        scannerUrl = url;
        logger.info(`Go scanner started on port ${SCANNER_PORT}.`);
    } else {
        logger.warn('Go scanner did not become healthy, using built-in scanner.');
        stopGoScanner();
    }
}

export function stopGoScanner() {
    const child = scannerProcess;
    scannerProcess = null;
    scannerUrl = null;
    child?.kill();
}

export function isGoScannerAvailable(): boolean {
    return scannerUrl !== null;
}

/**
 * Scans the library using the Go scanner.
 * Returns paths in the same format as the built-in scanner.
 *
 * @param libraryPath - The path to the manga library directory.
 * @param concurrencyLimit - The maximum number of mangas scanned concurrently.
 * @param createChapterCovers - Whether the scanner should pre-render chapter covers.
 */
export async function scanLibraryWithGoScanner(
    libraryPath: string,
    concurrencyLimit: number,
    createChapterCovers: boolean,
    reporter?: ScanReporter
): Promise<ScannedLibrary> {
    if (!scannerUrl) throw new Error('Go scanner is not available');

    const startTime = Date.now();

    const library = await postJson<ScannedLibrary>(`${scannerUrl}/api/scans`, {
        libraryPath,
        coversPath: createChapterCovers ? scannerCoversCachePath : '',
        concurrencyLimit,
    });

    // The Go scanner can't read RAR archives, so count their pages here.
    for (const manga of library.mangas) {
        for (const chapter of manga.chapters) {
            if (chapter.type !== ScannedChapterType.CBR) continue;
            try {
                chapter.totalPages = await countPagesInCbr(path.join(libraryPath, chapter.path));
            } catch (error) {
                logger.error(`Failed to count pages for chapter ${chapter.path}:`, error);
            }
        }
    }

    // The Go scanner doesn't report progress yet, so report the scan phase in one step.
    const totalManga = library.mangas.length;
    const totalChapters = library.mangas.reduce((acc, m) => acc + m.chapters.length, 0);
    reporter?.onEnumerated?.(totalManga);
    reporter?.onScanStep?.(totalManga, totalManga, totalChapters);

    logger.info(
        `Completed Go library scan in ${(Date.now() - startTime) / 1000}s: ${totalManga} manga(s), ${totalChapters} chapter(s) found.`
    );

    return library;
}

async function waitForHealthy(url: string): Promise<boolean> {
    const deadline = Date.now() + HEALTH_TIMEOUT_MS;
    while (Date.now() < deadline) {
        try {
            const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1000) });
            if (res.ok) return true;
        } catch {
            // not up yet
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return false;
}

/**
 * Sends a JSON POST request without a response timeout. Global fetch is not used here
 * because its default headers timeout would abort scans of large libraries.
 */
function postJson<T>(url: string, body: unknown): Promise<T> {
    const payload = JSON.stringify(body);

    return new Promise((resolve, reject) => {
        const req = http.request(
            url,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(payload),
                },
            },
            (res) => {
                const chunks: Buffer[] = [];
                res.on('data', (chunk) => chunks.push(chunk));
                res.on('error', reject);
                res.on('end', () => {
                    const text = Buffer.concat(chunks).toString('utf8');
                    let data: any;
                    try {
                        data = JSON.parse(text);
                    } catch {
                        return reject(new Error(`Invalid response from Go scanner: ${text}`));
                    }
                    if (!res.statusCode || res.statusCode >= 400) {
                        return reject(
                            new Error(
                                `Go scanner error (${res.statusCode}): ${data?.error ?? text}`
                            )
                        );
                    }
                    resolve(data as T);
                });
            }
        );
        req.on('error', reject);
        req.end(payload);
    });
}
