import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import { resetDatabase } from './helpers.js';

describe('health', () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it('reports readiness', async () => {
		const response = await request(app).get('/api/health');

		expect(response.status).toBe(200);
		expect(response.body).toEqual({ status: 'ok' });
	});

	it('does not serve the placeholder route', async () => {
		const response = await request(app).get('/api');

		expect(response.status).toBe(404);
	});
});
