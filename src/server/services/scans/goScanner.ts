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
 * @param coversCacheKey - Subdirectory of the covers cache to pre-render chapter covers into,
 *   or null to not pre-render them. Must be unique per library path, since covers are keyed by name.
 */
export async function scanLibraryWithGoScanner(
    libraryPath: string,
    concurrencyLimit: number,
    coversCacheKey: string | null,
    reporter?: ScanReporter
): Promise<ScannedLibrary> {
    if (!scannerUrl) throw new Error('Go scanner is not available');

    const startTime = Date.now();

    let library: ScannedLibrary | null = null;
    let scannerError: string | null = null;

    await streamEvents(
        `${scannerUrl}/api/scans`,
        {
            libraryPath,
            coversPath: coversCacheKey ? path.join(scannerCoversCachePath, coversCacheKey) : '',
            concurrencyLimit,
        },
        (event, data) => {
            switch (event) {
                case 'enumerated':
                    reporter?.onEnumerated?.(data.totalManga);
                    break;
                case 'progress':
                    reporter?.onScanStep?.(
                        data.scannedManga,
                        data.totalManga,
                        data.scannedChapters
                    );
                    break;
                case 'result':
                    library = data;
                    break;
                case 'error':
                    scannerError = data.error;
                    break;
            }
        }
    );

    if (scannerError) throw new Error(`Go scanner error: ${scannerError}`);
    if (!library) throw new Error('Go scanner stream ended without a result');
    const scannedLibrary: ScannedLibrary = library;

    // The Go scanner can't read RAR archives, so count their pages here.
    for (const manga of scannedLibrary.mangas) {
        for (const chapter of manga.chapters) {
            if (chapter.type !== ScannedChapterType.CBR) continue;
            try {
                chapter.totalPages = await countPagesInCbr(path.join(libraryPath, chapter.path));
            } catch (error) {
                logger.error(`Failed to count pages for chapter ${chapter.path}:`, error);
            }
        }
    }

    const totalManga = scannedLibrary.mangas.length;
    const totalChapters = scannedLibrary.mangas.reduce((acc, m) => acc + m.chapters.length, 0);

    logger.info(
        `Completed Go library scan in ${(Date.now() - startTime) / 1000}s: ${totalManga} manga(s), ${totalChapters} chapter(s) found.`
    );

    return scannedLibrary;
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
 * Sends a JSON POST request and reads the response as server-sent events, calling onEvent
 * with the parsed JSON data of each event. Resolves when the stream ends.
 * Global fetch is not used here because its default timeouts would abort long scans.
 */
function streamEvents(
    url: string,
    body: unknown,
    onEvent: (event: string, data: any) => void
): Promise<void> {
    const payload = JSON.stringify(body);

    return new Promise((resolve, reject) => {
        const req = http.request(
            url,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(payload),
                    Accept: 'text/event-stream',
                },
            },
            (res) => {
                res.on('error', reject);

                if (!res.statusCode || res.statusCode >= 400) {
                    const chunks: Buffer[] = [];
                    res.on('data', (chunk) => chunks.push(chunk));
                    res.on('end', () => {
                        const text = Buffer.concat(chunks).toString('utf8');
                        let message = text;
                        try {
                            message = JSON.parse(text).error ?? text;
                        } catch {
                            // not JSON
                        }
                        reject(new Error(`Go scanner error (${res.statusCode}): ${message}`));
                    });
                    return;
                }

                let event = 'message';
                let data: string[] = [];

                readline
                    .createInterface({ input: res, crlfDelay: Infinity })
                    .on('line', (line) => {
                        if (line === '') {
                            if (data.length > 0) {
                                try {
                                    onEvent(event, JSON.parse(data.join('\n')));
                                } catch (err) {
                                    logger.error(`Invalid ${event} event from Go scanner:`, err);
                                }
                            }
                            event = 'message';
                            data = [];
                        } else if (line.startsWith('event:')) {
                            event = line.slice(6).trim();
                        } else if (line.startsWith('data:')) {
                            data.push(line.slice(5).replace(/^ /, ''));
                        }
                        // Lines starting with ':' are heartbeat comments and are ignored.
                    })
                    .on('close', () => resolve());
            }
        );
        req.on('error', reject);
        req.end(payload);
    });
}
