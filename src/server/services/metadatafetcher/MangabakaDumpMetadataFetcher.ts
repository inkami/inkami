import fs from 'fs';
import { MangaMetadata } from '../../../common/interfaces/MetadataSevriceAttributes.js';
import { MetadataFetcher } from './MetadataFetcher.js';
import logger from '../../util/logging/logger.js';
import { QueryTypes, Sequelize } from 'sequelize';
import { MangaBakaDownloadService } from '../MangaBakaDownloadService.js';
import { updateJob, getActiveJob } from '../jobs.js';
import { MangaStatus } from '../../../common/interfaces/MangaAttributes.js';

const mangabakaDb = new Sequelize({
    dialect: 'sqlite',
    storage: MangaBakaDownloadService.getSqlitePath(),
    logging: false,
});

const SECONDARY_TITLE_COLUMNS = [
    'secondary_titles_en',
    'secondary_titles_ja',
    'secondary_titles_zh',
    'secondary_titles_es',
    'secondary_titles_fr',
    'secondary_titles_ko',
    'secondary_titles_de',
];

export class MangabakaDumpMetadataFetcher extends MetadataFetcher {
    override async fetchMetadata(title: string): Promise<MangaMetadata | null> {
        await this.downloadDbIfNeeded();

        let userInput = title.trim().replace(/[%_]/g, '');
        if (userInput.length > 200) userInput = userInput.slice(0, 200);

        // Do same normalization as "LOWER(REPLACE(title, ' ', ''))", that's why we don't use this.normalizeTitle
        const normalizedInput = title.trim().toLowerCase().replace(/\s+/g, '');

        mangabakaDb.authenticate().catch((err) => {
            logger.error('Failed to connect to Mangabaka SQLite database:', err);
        });

        const query = `
    SELECT *
    FROM Series
    WHERE state = "active" AND (
        LOWER(REPLACE(title, ' ', '')) = :normTitle
        OR LOWER(REPLACE(native_title, ' ', '')) = :normTitle
        OR LOWER(REPLACE(romanized_title, ' ', '')) = :normTitle
        ${SECONDARY_TITLE_COLUMNS.map(
            (col) => `OR EXISTS (
                    SELECT 1
                    FROM json_each(${col})
                    WHERE LOWER(REPLACE(json_extract(value, '$.title'), ' ', '')) = :normTitle
                )`
        ).join(' ')}
    )
    LIMIT 1;
`;

        const results: any[] = await mangabakaDb.query(query, {
            replacements: { normTitle: normalizedInput },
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

    private mangabakaStatusToMangaStatus(status?: string | null): MangaStatus | null {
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

    private parseMangaData(row: any): MangaMetadata | null {
        if (!row) return null;

        return {
            mangabakaId: (row as any).id.toString(),
            title: (row as any).title,
            altTitle: (row as any).native_title || undefined,
            description: (row as any).description,
            tags: JSON.parse((row as any).genres_v2 || '[]').map((tag: any) => tag.name.trim()),
            coverUrl: (row as any).cover_default || null,
            artist: JSON.parse((row as any).artists || '[]')[0] || null,
            author: JSON.parse((row as any).authors || '[]')[0] || null,
            status: this.mangabakaStatusToMangaStatus((row as any).status),
            contentRating: (row as any).content_rating || null,
        };
    }

    override async searchMetadata(query: string): Promise<MangaMetadata[]> {
        await this.downloadDbIfNeeded();

        let userInput = query.trim().replace(/[%_]/g, '');
        if (userInput.length > 200) userInput = userInput.slice(0, 200);

        // Do same normalization as "LOWER(REPLACE(title, ' ', ''))", that's why we don't use this.normalizeTitle
        const normalizedInput = query.trim().toLowerCase().replace(/\s+/g, '');

        mangabakaDb.authenticate().catch((err) => {
            logger.error('Failed to connect to Mangabaka SQLite database:', err);
        });

        const searchQuery = `
    SELECT *
    FROM Series
    WHERE state = "active" AND (
        LOWER(REPLACE(title, ' ', '')) LIKE :likeNormTitle
        OR LOWER(REPLACE(native_title, ' ', '')) LIKE :likeNormTitle
        OR LOWER(REPLACE(romanized_title, ' ', '')) LIKE :likeNormTitle
        ${SECONDARY_TITLE_COLUMNS.map(
            (col) => `OR EXISTS (
                    SELECT 1
                    FROM json_each(${col})
                    WHERE LOWER(REPLACE(json_extract(value, '$.title'), ' ', '')) LIKE :likeNormTitle
                )`
        ).join(' ')}
    )
    LIMIT 10;
`;

        const results: any[] = await mangabakaDb.query(searchQuery, {
            replacements: { likeNormTitle: `%${normalizedInput}%` },
            type: QueryTypes.SELECT,
        });

        if (results.length === 0) {
            logger.info(`No metadata found in Mangabaka dump for query: ${query}`);
            return [];
        }

        return results
            .map((row) => this.parseMangaData(row))
            .filter((data) => data !== null) as MangaMetadata[];
    }
}
