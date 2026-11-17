import fs from 'fs';
import { SeriesMetadata } from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import { externalId, MetadataFetcher } from './MetadataFetcher.js';
import { extractMangabakaTags } from './mangabakaTags.js';
import logger from '../../util/logging/logger.js';
import { QueryTypes, Sequelize } from 'sequelize';
import { MangaBakaDownloadService } from '../MangaBakaDownloadService.js';
import { updateJob, getActiveJob } from '../jobs.js';
import { isSeriesType, SeriesStatus } from '@inkami/shared/interfaces/SeriesAttributes';
import {
    buildTitleLookup,
    hasTitleLookup,
    normalizeLookupTitle,
    TITLE_LOOKUP_TABLE,
} from './mangabakaTitleLookup.js';

const mangabakaDb = new Sequelize({
    dialect: 'sqlite',
    storage: MangaBakaDownloadService.getSqlitePath(),
    logging: false,
});

let titleLookupReady: Promise<void> | null = null;

/**
 * Builds the title lookup table if the dump doesn't have it yet, which is the case for dumps
 * downloaded before the table was introduced. Concurrent callers share the same build.
 */
function ensureTitleLookup(): Promise<void> {
    titleLookupReady ??= (async () => {
        if (!(await hasTitleLookup(mangabakaDb))) await buildTitleLookup(mangabakaDb);
    })().catch((err) => {
        titleLookupReady = null;
        throw err;
    });
    return titleLookupReady;
}

export class MangabakaDumpMetadataFetcher extends MetadataFetcher {
    override async fetchMetadata(title: string): Promise<SeriesMetadata | null> {
        await this.downloadDbIfNeeded();
        await ensureTitleLookup();

        // A light novel and its manga adaptation often share a title. Only image based books can
        // be read so far, so novels rank last. Otherwise the lowest id wins, which is the series
        // a scan of the series table would find first.
        const query = `
    SELECT s.*
    FROM ${TITLE_LOOKUP_TABLE} l
    JOIN series s ON s.id = l.series_id
    WHERE l.norm_title = :normTitle
    ORDER BY s.type = 'novel', l.series_id
    LIMIT 1;
`;

        const results: any[] = await mangabakaDb.query(query, {
            replacements: { normTitle: normalizeLookupTitle(title) },
            type: QueryTypes.SELECT,
        });

        if (results.length === 0) {
            logger.info(`No metadata found in Mangabaka dump for title: ${title}`);
            return null;
        }

        return this.parseMangaData(results[0]);
    }

    private async downloadDbIfNeeded(): Promise<void> {
        if (!fs.existsSync(MangaBakaDownloadService.getSqlitePath())) {
            logger.info('Mangabaka SQLite not found. Downloading...');

            // Check if there's an active job to report database download progress
            const activeJob = getActiveJob();
            let reporter;

            if (activeJob) {
                reporter = {
                    onDownloadProgress: (phase: string, progress?: number) => {
                        updateJob(activeJob.id, {
                            phase: 'downloading-db',
                            progress: progress || 0,
                        });
                        logger.info(
                            `Database download: ${phase} (${Math.round((progress || 0) * 100)}%)`
                        );
                    },
                };
            }

            await MangaBakaDownloadService.downloadMangabakaSqlite(reporter);
        }
    }

    private mangabakaStatusToSeriesStatus(status?: string | null): SeriesStatus | null {
        if (!status) return null;
        switch (status) {
            case 'releasing':
                return 'ongoing';
            case 'completed':
                return 'completed';
            case 'hiatus':
                return 'hiatus';
            case 'cancelled':
                return 'cancelled';
            case 'upcoming':
                return 'upcoming';
            case 'unknown':
            default:
                return null;
        }
    }

    private parseMangaData(row: any): SeriesMetadata | null {
        if (!row) return null;

        return {
            externalIds: {
                mangabaka_id: externalId(row.id),
                anilist_id: externalId(row.source_anilist_id),
                mal_id: externalId(row.source_my_anime_list_id),
                mangaupdates_id: externalId(row.source_manga_updates_id),
                kitsu_id: externalId(row.source_kitsu_id),
            },
            title: (row as any).title,
            altTitle: (row as any).native_title || undefined,
            description: (row as any).description,
            tags: extractMangabakaTags(
                JSON.parse((row as any).tags_v2 || '[]'),
                JSON.parse((row as any).genres_v2 || '[]')
            ),
            coverUrl: (row as any).cover_x150_x3 || null,
            artist: JSON.parse((row as any).artists || '[]')[0] || null,
            author: JSON.parse((row as any).authors || '[]')[0] || null,
            status: this.mangabakaStatusToSeriesStatus((row as any).status),
            type: isSeriesType((row as any).type ?? '') ? (row as any).type : null,
            contentRating: (row as any).content_rating || null,
        };
    }

    override async searchMetadata(query: string): Promise<SeriesMetadata[]> {
        await this.downloadDbIfNeeded();
        await ensureTitleLookup();

        let userInput = query.trim().replace(/[%_]/g, '');
        if (userInput.length > 200) userInput = userInput.slice(0, 200);

        const searchQuery = `
    SELECT *
    FROM series
    WHERE id IN (
        SELECT DISTINCT series_id
        FROM ${TITLE_LOOKUP_TABLE}
        WHERE norm_title LIKE :likeNormTitle
        ORDER BY series_id
        LIMIT 10
    )
    ORDER BY id;
`;

        const results: any[] = await mangabakaDb.query(searchQuery, {
            replacements: { likeNormTitle: `%${normalizeLookupTitle(userInput)}%` },
            type: QueryTypes.SELECT,
        });

        if (results.length === 0) {
            logger.info(`No metadata found in Mangabaka dump for query: ${query}`);
            return [];
        }

        return results
            .map((row) => this.parseMangaData(row))
            .filter((data) => data !== null) as SeriesMetadata[];
    }
}
