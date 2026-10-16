import request from 'supertest';
import bcrypt from 'bcrypt';
import { generateSecret, generateSync } from 'otplib';
import { describe, it, expect, beforeAll } from 'vitest';
import type { Express } from 'express';
import { createApp } from '../../src/server/app';
import { initDatabase, db } from '../../src/server/db/initDatabase';
import { generateBackupCodes, hashBackupCodes } from '../../src/server/services/totpService';

const PASSWORD = 'correct-horse';

function cookieValue(res: request.Response, name: string): string | undefined {
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const cookie = cookies.find((c) => c.startsWith(`${name}=`));
    return cookie?.split(';')[0].slice(name.length + 1);
}

describe('v1 auth (integration)', () => {
    let app: Express;
    const totpSecret = generateSecret();
    const backupCodes = generateBackupCodes(2);

    beforeAll(async () => {
        await initDatabase();
        app = (await createApp({ initI18n: false })) as Express;

        const password = await bcrypt.hash(PASSWORD, 4);
        await db.Users.create({ username: 'alice', password, role: 'admin' });
        await db.Users.create({
            username: 'bob',
            password,
            role: 'user',
            totp_enabled: true,
            totp_secret: totpSecret,
            totp_backup_codes: hashBackupCodes(backupCodes),
        });
    });

    it('web login sets cookies and does not expose the refresh token', async () => {
        const res = await request(app)
            .post('/api/v1/auth/login')
            .send({ username: 'alice', password: PASSWORD });

        expect(res.status).toBe(200);
        expect(cookieValue(res, 'token')).toBeTruthy();
        expect(cookieValue(res, 'refreshToken')).toBeTruthy();
        expect(res.body.accessToken).toBeTruthy();
        expect(res.body.refreshToken).toBeUndefined();
    });

    it('web refresh and logout work with cookies', async () => {
        const agent = request.agent(app);
        await agent
            .post('/api/v1/auth/login')
            .send({ username: 'alice', password: PASSWORD })
            .expect(200);

        const refreshed = await agent.post('/api/v1/auth/refresh');
        expect(refreshed.status).toBe(200);
        expect(cookieValue(refreshed, 'refreshToken')).toBeTruthy();

        await agent.post('/api/v1/auth/logout').expect(204);
        await agent.post('/api/v1/auth/refresh').expect(401);
    });

    it('app login returns tokens in the body without cookies', async () => {
        const res = await request(app)
            .post('/api/v1/auth/login')
            .send({ username: 'alice', password: PASSWORD, client: 'app' });

        expect(res.status).toBe(200);
        expect(res.headers['set-cookie']).toBeUndefined();
        expect(res.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 600 });
        expect(res.body.accessToken).toBeTruthy();
        expect(res.body.refreshToken).toBeTruthy();
        expect(new Date(res.body.refreshExpiresAt).getTime()).toBeGreaterThan(Date.now());

        const me = await request(app)
            .get('/api/v1/users/me')
            .set('Authorization', `Bearer ${res.body.accessToken}`);
        expect(me.status).toBe(200);
    });

    it('app refresh rotates tokens and detects reuse', async () => {
        const login = await request(app)
            .post('/api/v1/auth/login')
            .send({ username: 'alice', password: PASSWORD, client: 'app' });
        const firstRefresh = login.body.refreshToken;

        const refreshed = await request(app)
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: firstRefresh });
        expect(refreshed.status).toBe(200);
        expect(refreshed.headers['set-cookie']).toBeUndefined();
        expect(refreshed.body.refreshToken).toBeTruthy();
        expect(refreshed.body.refreshToken).not.toBe(firstRefresh);

        // reusing the consumed token revokes the whole family
        const reused = await request(app)
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: firstRefresh });
        expect(reused.status).toBe(401);

        const afterReuse = await request(app)
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: refreshed.body.refreshToken });
        expect(afterReuse.status).toBe(401);
    });

    it('sessions list marks the current session, also after a refresh', async () => {
        const login = (client: string) =>
            request(app)
                .post('/api/v1/auth/login')
                .send({ username: 'alice', password: PASSWORD, client });
        const a = await login('app');
        const b = await login('app');

        const sessionsFor = async (accessToken: string) =>
            (
                await request(app)
                    .get('/api/v1/sessions')
                    .set('Authorization', `Bearer ${accessToken}`)
                    .expect(200)
            ).body as { id: number; current: boolean }[];

        const before = await sessionsFor(a.body.accessToken);
        expect(before.filter((s) => s.current)).toHaveLength(1);

        const refreshed = await request(app)
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: a.body.refreshToken });
        const after = await sessionsFor(refreshed.body.accessToken);
        const current = after.filter((s) => s.current);
        expect(current).toHaveLength(1);
        expect(current[0].id).not.toBe(before.find((s) => s.current)!.id);

        // revoking another session from this one logs that one out
        const other = (await sessionsFor(b.body.accessToken)).find((s) => s.current)!;
        await request(app)
            .delete(`/api/v1/sessions/${other.id}`)
            .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
            .expect(200);
        await request(app)
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: b.body.refreshToken })
            .expect(401);
    });

    it('app logout revokes the refresh token', async () => {
        const login = await request(app)
            .post('/api/v1/auth/login')
            .send({ username: 'alice', password: PASSWORD, client: 'app' });

        await request(app)
            .post('/api/v1/auth/logout')
            .send({ refreshToken: login.body.refreshToken })
            .expect(204);

        await request(app)
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: login.body.refreshToken })
            .expect(401);
    });

    it('rejects an unknown client type', async () => {
        await request(app)
            .post('/api/v1/auth/login')
            .send({ username: 'alice', password: PASSWORD, client: 'desktop' })
            .expect(400);
    });

    it('app login with 2FA requires a TOTP code', async () => {
        const first = await request(app)
            .post('/api/v1/auth/login')
            .send({ username: 'bob', password: PASSWORD, client: 'app' });
        expect(first.status).toBe(422);
        expect(first.body.requiresTOTP).toBe(true);
        expect(first.body.accessToken).toBeUndefined();

        const wrong = await request(app)
            .post('/api/v1/auth/login')
            .send({ username: 'bob', password: PASSWORD, client: 'app', totpToken: '000000' });
        expect(wrong.status).toBe(401);

        const ok = await request(app)
            .post('/api/v1/auth/login')
            .send({
                username: 'bob',
                password: PASSWORD,
                client: 'app',
                totpToken: generateSync({ secret: totpSecret }),
            });
        expect(ok.status).toBe(200);
        expect(ok.body.refreshToken).toBeTruthy();
    });

    it('app login with 2FA accepts a backup code once', async () => {
        const body = {
            username: 'bob',
            password: PASSWORD,
            client: 'app',
            backupCode: backupCodes[0],
        };

        const ok = await request(app).post('/api/v1/auth/login').send(body);
        expect(ok.status).toBe(200);
        expect(ok.body.accessToken).toBeTruthy();

        const reused = await request(app).post('/api/v1/auth/login').send(body);
        expect(reused.status).toBe(401);
    });
});
