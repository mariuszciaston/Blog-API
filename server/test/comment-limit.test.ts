import request from 'supertest';
import { test, vi } from 'vitest';

import { app } from '../src/app.js';
import { discussion } from './post-helpers.js';

vi.hoisted(() => vi.stubEnv('COMMENT_RATE_LIMIT_MAX', '1'));

test('the configured submission limit leaves discussion reads available', async () => {
	const { path } = await discussion();
	const submit = () => request(app).post(path).send({ content: 'Hello' });
	const response = await submit().expect(201);
	await submit().expect(429, {
		error: { message: 'Too many comment submissions' },
	});
	await request(app)
		.get(path)
		.expect(200, { data: [(response.body as { data: unknown }).data] });
});
