import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { createApp } from '../src/server/app';

describe('App endpoints', () => {
    it('GET /health responds 200 with ok true', async () => {
        const app = await createApp({ initI18n: false });
        const res = await request(app).get('/health');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true });
    });
});
