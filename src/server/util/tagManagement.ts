import { TagColor } from '../../common/interfaces/TagAttributes.js';
import { db } from '../db/initDatabase.js';
import { sequelize } from '../db/sequelize.js';
import tagColors from './tagColors.json' with { type: 'json' };
import logger from '../util/logging/logger.js';

// /**
//  * Find or create a tag by name and return its ID.
//  * @param tagName The name of the tag to find or create.
//  * @param transaction The database transaction to use for the operation.
//  * @returns The ID of the found or created tag.
//  */
// async function findOrCreateTag(tagName: string, transaction?: any): Promise<number> {
//     const tagSlug = createTagSlug(tagName);
//     const tagColor = getTagColor(tagSlug);

//     const [tag] = await db.Tags.findOrCreate({
//         where: { slug: tagSlug },
//         defaults: { name: tagName, color: tagColor, slug: tagSlug },
//         transaction,
//     });
//     return tag.getDataValue('id');
// }

/**
 * Associate tags with a manga through the MangaTags junction table.
 * @param mangaId The ID of the manga to associate tags with.
 * @param tags Array of tag names to associate with the manga.
 * @param transaction The database transaction to use for the operation.
 */
export async function associateTagsWithManga(
    mangaId: string,
    tags: string[] | undefined | null,
    transaction?: any
): Promise<void> {
    const externalTransaction = !!transaction;
    const tx = transaction || (await sequelize.transaction());

    try {
        await db.MangaTags.destroy({ where: { manga_id: mangaId }, transaction: tx });

        if (!tags || tags.length === 0) {
            if (!externalTransaction) await tx.commit();
            return;
        }

        for (const rawTag of tags) {
            const tagName = (rawTag ?? '').toString().trim();
            if (!tagName) continue;

            const slug = createTagSlug(tagName);
            // skip tags that cannot produce a valid slug
            if (!slug || slug.length === 0) continue;

            const color = getTagColor(slug);

            let tagRecord: any = null;
            try {
                const [tag] = await db.Tags.findOrCreate({
                    where: { slug },
                    defaults: { name: tagName, color, slug },
                    transaction: tx,
                });
                tagRecord = tag;
            } catch (err: any) {
                logger.warn(`findOrCreate for tag ${tagName} failed: ${err?.message || err}`);
                tagRecord = await db.Tags.findOne({ where: { slug }, transaction: tx });
                if (!tagRecord) continue;
            }

            try {
                await db.MangaTags.create(
                    { manga_id: mangaId, tag_id: tagRecord.getDataValue('id') },
                    { transaction: tx }
                );
            } catch (err: any) {
                logger.warn(
                    `Failed to associate tag "${tagName}" (slug: '${slug}') with manga ${mangaId}: ${err?.message || err}`
                );
                continue;
            }
        }

        if (!externalTransaction) await tx.commit();
    } catch (err) {
        if (!externalTransaction) await tx.rollback();
        throw err;
    }
}

/**
 * Create a URL-friendly slug from a tag name.
 * @param tag The tag name to convert to a slug.
 * @returns The generated slug.
 */
export function createTagSlug(tag: string): string {
    return tag
        .trim()
        .toLowerCase()
        .normalize('NFKD') // decompose accents (e.g. café → café)
        .replace(/[\u0300-\u036f]/g, '') // strip accents
        .replace(/[^a-z0-9\s-]/g, '') // remove non-alphanumeric except spaces/hyphens
        .replace(/\s+/g, '-') // collapse whitespace into hyphens
        .replace(/-+/g, '-') // collapse multiple hyphens
        .replace(/^-|-$/g, ''); // trim leading & trailing hyphens
}

/**
 * Get the color for a tag based on its slug.
 * @param slug The slug of the tag.
 * @returns The color associated with the tag.
 */
export function getTagColor(slug: string): TagColor {
    if (tagColors.red.includes(slug)) return 'red';
    if (tagColors.yellow.includes(slug)) return 'yellow';
    return 'normal';
}
