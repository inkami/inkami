import { Op } from 'sequelize';
import { db } from '../db/initDatabase.js';
import logger from '../util/logging/logger.js';
import cron, { type ScheduledTask } from 'node-cron';

/**
 * Service for cleaning up old, expired, revoked, and consumed refresh tokens
 */
export class TokenCleanupService {
    private static task?: ScheduledTask;

    /**
     * Start the scheduled cleanup task if not already running
     */
    public static startScheduledCleanup(): void {
        if (this.task) {
            logger.warn('Token cleanup task is already running.');
            return;
        }

        // Schedule the cleanup to run daily at 2:00 AM
        this.task = cron.schedule(
            '0 2 * * *',
            async () => {
                logger.info('Running scheduled token cleanup...');
                try {
                    await this.cleanupTokens();
                } catch (error) {
                    logger.error('Scheduled token cleanup failed:', error);
                }
            },
            {
                timezone: 'UTC',
            }
        );

        this.task.start();
        logger.info('Started scheduled token cleanup task to run daily at 2:00 AM UTC.');
    }

    /**
     * Stop the scheduled cleanup task if running
     */
    public static stopScheduledCleanup(): void {
        if (!this.task) {
            logger.warn('Token cleanup task is not running.');
            return;
        }

        this.task.stop();
        this.task = undefined;
        logger.info('Stopped scheduled token cleanup task.');
    }

    /**
     * Clean up refresh tokens that meet cleanup criteria:
     * - Expired tokens (past expires_at date)
     * - Revoked tokens (revoked_at is set)
     * - Consumed tokens older than a grace period (consumed_at is set and older than 24 hours)
     * - Orphaned tokens (tokens with no valid parent/child chain and older than 30 days)
     */
    static async cleanupTokens(): Promise<void> {
        try {
            logger.info('Starting refresh token cleanup...');

            const now = new Date();
            const gracePeriodHours = 24;
            const orphanGracePeriodDays = 30;

            const gracePeriodCutoff = new Date(now.getTime() - gracePeriodHours * 60 * 60 * 1000);
            const orphanCutoff = new Date(
                now.getTime() - orphanGracePeriodDays * 24 * 60 * 60 * 1000
            );

            const expiredCount = await db.RefreshTokens.destroy({
                where: {
                    expires_at: {
                        [Op.lt]: now,
                    },
                },
            });

            const revokedCount = await db.RefreshTokens.destroy({
                where: {
                    revoked_at: {
                        [Op.not]: null,
                    },
                },
            });

            const consumedCount = await db.RefreshTokens.destroy({
                where: {
                    consumed_at: {
                        [Op.and]: [{ [Op.not]: null }, { [Op.lt]: gracePeriodCutoff }],
                    },
                },
            });

            const orphanedCount = await db.RefreshTokens.destroy({
                where: {
                    [Op.and]: [
                        { expires_at: { [Op.gte]: now } },
                        { revoked_at: { [Op.is]: null } },
                        { consumed_at: { [Op.is]: null } },
                        { created_at: { [Op.lt]: orphanCutoff } },
                        {
                            [Op.or]: [
                                { parent_id: { [Op.is]: null } },
                                { child_id: { [Op.is]: null } },
                            ],
                        },
                    ],
                },
            });

            const totalCleaned = expiredCount + revokedCount + consumedCount + orphanedCount;

            logger.info(`Token cleanup completed. Removed ${totalCleaned} tokens.`);

            const remainingCount = await db.RefreshTokens.count({
                where: {
                    [Op.and]: [
                        { expires_at: { [Op.gte]: now } },
                        { revoked_at: { [Op.is]: null } },
                        { consumed_at: { [Op.is]: null } },
                    ],
                },
            });

            logger.info(`Active refresh tokens remaining: ${remainingCount}`);
        } catch (error) {
            logger.error('Error during token cleanup:', error);
            throw error;
        }
    }

    /**
     * Get statistics about tokens in the database
     * Useful for monitoring and debugging
     */
    static async getTokenStats(): Promise<{
        total: number;
        active: number;
        expired: number;
        revoked: number;
        consumed: number;
    }> {
        const now = new Date();

        const [total, active, expired, revoked, consumed] = await Promise.all([
            db.RefreshTokens.count(),
            db.RefreshTokens.count({
                where: {
                    [Op.and]: [
                        { expires_at: { [Op.gte]: now } },
                        { revoked_at: { [Op.is]: null } },
                        { consumed_at: { [Op.is]: null } },
                    ],
                },
            }),
            db.RefreshTokens.count({
                where: {
                    expires_at: { [Op.lt]: now },
                },
            }),
            db.RefreshTokens.count({
                where: {
                    revoked_at: { [Op.not]: null },
                },
            }),
            db.RefreshTokens.count({
                where: {
                    consumed_at: { [Op.not]: null },
                },
            }),
        ]);

        return { total, active, expired, revoked, consumed };
    }
}
