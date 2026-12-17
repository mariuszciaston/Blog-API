import request from 'supertest';
import { test } from 'vitest';

import { app } from '../src/app.js';

test('unknown API routes return a JSON error', async () => {
	await request(app)
		.get('/api/unknown')
		.expect(404, { error: { message: 'Not found' } });
});
