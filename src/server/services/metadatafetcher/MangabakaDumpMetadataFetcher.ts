import fs from 'fs';
import { MangaMetadata } from '../../../common/interfaces/MetadataSevriceAttributes.js';
import { MetadataFetcher } from './MetadataFetcher.js';
import logger from '../../util/logging/logger.js';
import { QueryTypes, Sequelize } from 'sequelize';
import { MangaBakaDownloadService } from '../MangaBakaDownloadService.js';
import levenshtein from 'fast-levenshtein';
import { updateJob, getActiveJob } from '../jobs.js';

const mangabakaDb = new Sequelize({
    dialect: 'sqlite',
    storage: MangaBakaDownloadService.getSqlitePath(),
    logging: false,
});

const TITLE_COLUMNS = ['title', 'native_title', 'romanized_title'];

const SECONDARY_TITLE_COLUMNS = [
    'secondary_titles_en',
    'secondary_titles_ja',
    'secondary_titles_zh',
    'secondary_titles_es',
    'secondary_titles_fr',
    'secondary_titles_ko',
    'secondary_titles_de',
];

function normalizeForCompare(s?: string | null): string {
    if (!s) return '';
    return s
        .toLowerCase()
        .normalize('NFKD') // unicode normalization
        .replace(/[\p{Diacritic}]/gu, '') // remove diacritics
        .replace(/[:’'".,–—(){}[\]!?/\\|+*&^%$#@~`<>;:–—–]/g, '') // remove punctuation
        .replace(/\s+/g, ' ') // collapse spaces
        .trim();
}

function extractSecondaryTitles(rawJson: string | null): string[] {
    if (!rawJson) return [];
    try {
        const arr = JSON.parse(rawJson);
        if (!Array.isArray(arr)) return [];
        return arr
            .map((o: any) => (o && typeof o.title === 'string' ? o.title : null))
            .filter(Boolean);
    } catch {
        return [];
    }
}

function similarityScore(a: string, b: string): number {
    if (!a && !b) return 1;
    if (!a || !b) return 0;
    const la = a.length;
    const lb = b.length;
    const maxL = Math.max(la, lb);
    if (maxL === 0) return 1;
    const dist = levenshtein.get(a, b);
    // normalized similarity: 1.0 = identical, 0.0 = completely different
    return 1 - dist / maxL;
}

export class MangabakaDumpMetadataFetcher extends MetadataFetcher {
    override async fetchMetadata(title: string): Promise<MangaMetadata | null> {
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

        let userInput = title.trim();
        if (userInput.length > 200) userInput = userInput.slice(0, 200);

        function escapeLike(s: string) {
            return s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
        }

        const tokens = Array.from(
            new Set(
                userInput
                    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 6) // limit number of tokens to avoid huge query
                    .map((t) => t.toLowerCase())
            )
        );

        if (tokens.length === 0) return null;

        const replacements: Record<string, string> = {};
        tokens.forEach((tok, i) => {
            replacements[`t${i}`] = `%${escapeLike(tok)}%`;
        });

        const mainTitleConditions: string[] = [];
        TITLE_COLUMNS.forEach((col) => {
            tokens.forEach((_, i) => mainTitleConditions.push(`${col} LIKE :t${i} ESCAPE '\\'`));
        });

        const secondaryConditions: string[] = [];
        SECONDARY_TITLE_COLUMNS.forEach((jsonCol) => {
            tokens.forEach((_, i) => {
                secondaryConditions.push(`EXISTS (
          SELECT 1 FROM json_each(${jsonCol})
          WHERE json_each.value ->> '$.title' LIKE :t${i} ESCAPE '\\'
        )`);
            });
        });

        const whereParts = [
            '(' + mainTitleConditions.join(' OR ') + ')',
            '(' + secondaryConditions.join(' OR ') + ')',
        ]
            .filter(Boolean)
            .join(' OR ');

        const sql = `
      SELECT *
      FROM series
      WHERE ${whereParts}
      LIMIT 200; -- cap results returned for JS scoring
    `;

        let rows: any[] = [];
        try {
            rows = (await mangabakaDb.query(sql, {
                replacements,
                type: QueryTypes.SELECT,
            })) as any[];
        } catch (err) {
            logger.error('Error querying Mangabaka DB for candidates', err);
            return null;
        }

        if (!rows || rows.length === 0) return null;

        const normalizedQuery = normalizeForCompare(userInput);

        type Candidate = { row: any; bestScore: number; bestTitle: string };

        const candidates: Candidate[] = rows.map((row) => {
            const titles: string[] = [];

            TITLE_COLUMNS.forEach((c) => {
                if (row[c]) titles.push(String(row[c]));
            });

            SECONDARY_TITLE_COLUMNS.forEach((c) => {
                const vals = extractSecondaryTitles(row[c]);
                titles.push(...vals);
            });

            const normTitles = titles.filter(Boolean).map((t) => normalizeForCompare(t));

            let bestScore = 0;
            let bestTitle = '';
            for (const t of normTitles) {
                const s = similarityScore(normalizedQuery, t);
                if (s > bestScore) {
                    bestScore = s;
                    bestTitle = t;
                }
            }

            return { row, bestScore, bestTitle };
        });

        candidates.sort((a, b) => b.bestScore - a.bestScore);

        const top = candidates[0];
        const THRESHOLD = 0.7; // tune this: 0.7 = fairly permissive, 0.85 = strict
        if (!top || top.bestScore < THRESHOLD) {
            return null;
        }

        const r = top.row;
        return {
            mangabakaId: (r as any).id.toString(),
            title: (r as any).title,
            altTitle: (r as any).native_title || undefined,
            description: (r as any).description,
            tags: JSON.parse((r as any).genres || '[]'),
            coverUrl: (r as any).cover_default || null,
            artist: JSON.parse((r as any).artists || '[]')[0] || null,
            author: JSON.parse((r as any).authors || '[]')[0] || null,
            status: (r as any).status || null,
            contentRating: (r as any).content_rating || null,
        };
    }
}
