import request from 'supertest';
import { test } from 'vitest';

import { app } from '../src/app.js';

test('unknown API routes return a JSON error', async () => {
	await request(app)
		.get('/api/unknown')
		.expect(404, { error: { message: 'Not found' } });
});

test.each(['BLOG_ORIGIN', 'DASHBOARD_ORIGIN'])(
	'%s can preflight an authenticated edit',
	async (key) => {
		const origin = process.env[key]!;
		await request(app)
			.options('/api/posts/1')
			.set('Origin', origin)
			.set('Access-Control-Request-Method', 'PUT')
			.set('Access-Control-Request-Headers', 'authorization,content-type')
			.expect('Access-Control-Allow-Origin', origin)
			.expect('Access-Control-Allow-Methods', /PUT/)
			.expect('Access-Control-Allow-Headers', 'authorization,content-type')
			.expect(204);
	},
);

test('invalid post fields identify corrections without echoing submitted values', async () => {
	await request(app)
		.post('/api/posts')
		.send({ content: 'private'.repeat(15000), title: ' ' })
		.expect(400, {
			error: {
				fields: {
					content: 'Expected nonblank text up to 100000 characters',
					title: 'Expected nonblank text up to 200 characters',
				},
				message: 'Validation failed',
			},
		});
});

test.each([
	['/api/auth/login', 1],
	['/api/posts', 2],
])('rejects JSON larger than the %s limit', async (path, mib) => {
	await request(app)
		.post(path)
		.send({ content: 'a'.repeat(mib * 1024 * 1024) })
		.expect(413, { error: { message: 'Payload too large' } });
});

test('malformed JSON never echoes private input', async () => {
	await request(app)
		.post('/api/auth/login')
		.type('json')
		.send('{"password":"secret"')
		.expect(400, { error: { message: 'Invalid JSON' } });
});
