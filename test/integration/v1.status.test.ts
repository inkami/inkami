import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { createApp } from '../../src/server/app';

describe('v1 routes (integration)', () => {
    it('GET /api/v1/status returns ok', async () => {
        const app = await createApp({ initI18n: false });
        const res = await request(app).get('/api/v1/status');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'ok' });
    });
});
