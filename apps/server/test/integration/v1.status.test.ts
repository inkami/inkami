import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { createApp } from '../../src/app';
import { VERSION } from '@inkami/shared/version';

describe('v1 routes (integration)', () => {
    it('GET /api/v1/about returns ok', async () => {
        const app = await createApp({ initI18n: false });
        const res = await request(app).get('/api/v1/about');
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ status: 'ok', version: VERSION });
        expect(typeof res.body.name).toBe('string');
    });
});
