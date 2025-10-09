// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { Request } from 'express';
import { AuthUser } from '../src/common/interfaces/UserAttributes.ts';

declare global {
    namespace Express {
        interface Request {
            user?: AuthUser;
        }
    }
}
