import { NextFunction, Response, Request } from 'express';
import { UserRole } from '../../common/interfaces/UserAttributes.js';

export function requireRole(role: UserRole) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }

        if (user.role !== role) {
            res.status(403).json({ error: 'Forbidden' });
            return;
        }

        next();
    };
}
