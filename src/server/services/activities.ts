import { ActivityLevel, ActivityType } from '../../common/interfaces/ActivityAttributes.js';
import { db } from '../db/initDatabase.js';

export function createActivity({
    level,
    name,
    overview,
    type,
    userId,
}: {
    level: ActivityLevel;
    type: ActivityType;
    name: string;
    overview?: string | null;
    userId?: number | null;
}): void {
    try {
        if (userId !== null && userId !== undefined && userId === 0) {
            userId = null;
        }

        db.Activities.create({
            level,
            name,
            overview,
            type,
            user_id: userId,
        });
    } catch (error) {
        console.error('Error creating activity:', error);
    }
}
