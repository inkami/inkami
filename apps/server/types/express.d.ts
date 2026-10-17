// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { Request } from 'express';
import { AuthUser } from '@inkami/shared/interfaces/UserAttributes';

declare global {
    namespace Express {
        interface Request {
            user?: AuthUser;
        }
    }
}
