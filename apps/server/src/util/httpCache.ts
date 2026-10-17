import { Request, Response } from 'express';
import fs from 'fs';

/** Pages only change when the chapter file is rewritten (e.g. first page deleted). */
export const PAGE_MAX_AGE = 60 * 60 * 24; // 1 day
/** Covers can be replaced at any time; clients revalidate cheaply via ETag. */
export const COVER_MAX_AGE = 60 * 60; // 1 hour

/**
 * Sets Cache-Control and a weak ETag derived from the source file's size and mtime,
 * so it can be computed before any expensive extraction or conversion.
 * Responses are `private` because every image route requires authentication.
 * @param sourcePath The file the image comes from (the image itself, or the archive containing it).
 * @param variant Anything else that changes the response bytes, e.g. page index or format.
 * @returns True if the client's cached copy is still fresh and a 304 was sent.
 */
export async function handleConditionalGet(
    req: Request,
    res: Response,
    sourcePath: string,
    maxAge: number,
    variant: string = ''
): Promise<boolean> {
    const stat = await fs.promises.stat(sourcePath);
    const tag = `${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}`;

    res.setHeader('Cache-Control', `private, max-age=${maxAge}`);
    res.setHeader('ETag', `W/"${variant ? `${tag}-${variant}` : tag}"`);
    res.setHeader('Last-Modified', stat.mtime.toUTCString());

    if (req.fresh) {
        res.status(304).end();
        return true;
    }
    return false;
}
