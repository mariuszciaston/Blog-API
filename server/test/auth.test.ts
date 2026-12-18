import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAuthor, readToken } from './auth-helpers.js';

vi.hoisted(() => vi.stubEnv('JWT_EXPIRES_IN', undefined));

const email = 'author@example.test';
const password = ' ' + 'é'.repeat(35) + ' ';
const secret = process.env.JWT_SECRET!;
let id: number;

beforeEach(async () => {
	({ id } = await createAuthor(email, password, 2));
});

afterEach(async () => {
	if (id) await prisma.author.delete({ where: { id } });
});

afterAll(async () => {
	await prisma.$disconnect();
});

async function login() {
	const startedAt = Date.now();
	const response = await request(app)
		.post('/api/auth/login')
		.send({ email: '  AUTHOR@Example.test ', password })
		.expect(200);
	return readToken(response, startedAt, 86400);
}

test('login normalizes email and issues a signed 24-hour token without private data', async () => {
	const { claims } = await login();
	expect(claims).toEqual({ sub: String(id), tokenVersion: 2 });
});

test('wrong, trimmed, overlong and unknown credentials return the same error', async () => {
	for (const credentials of [
		{ email, password: 'wrong' },
		{ email, password: password.trim() },
		{ email, password: password + 'x' },
		{ email: 'unknown@example.test', password },
	]) {
		await request(app)
			.post('/api/auth/login')
			.send(credentials)
			.expect(401, { error: { message: 'Invalid credentials' } });
	}
});

test('rejects invalid and unknown login fields without echoing input', async () => {
	for (const input of [
		{ email },
		{ email, password: [] },
		{ email, id, password },
	]) {
		await request(app)
			.post('/api/auth/login')
			.send(input)
			.expect(400, {
				error: {
					...('id' in input ? {} : { fields: { password: 'Invalid value' } }),
					message: 'Validation failed',
				},
			});
	}
});

test('me returns only the current profile and rejects the token after a version change', async () => {
	const { token } = await login();
	const me = () =>
		request(app).get('/api/auth/me').auth(token, { type: 'bearer' });
	await prisma.author.update({ data: { name: 'Updated' }, where: { id } });
	await me().expect(200, { data: { email, id, name: 'Updated' } });
	await prisma.author.update({
		data: { tokenVersion: { increment: 1 } },
		where: { id },
	});
	await me().expect(401);
});

test('me requires a signed, expiring Bearer token for an existing author', async () => {
	const claims = { sub: String(id), tokenVersion: 2 };
	const sign = (payload: object) =>
		jwt.sign(payload, secret, { expiresIn: '1h' });
	await request(app).get('/api/auth/me').expect(401);
	for (const header of [
		'Bearer malformed',
		'Basic ' + sign(claims),
		'Bearer ' + jwt.sign(claims, 'wrong secret', { expiresIn: '1h' }),
		'Bearer ' + jwt.sign(claims, secret, { expiresIn: -1 }),
		'Bearer ' + jwt.sign(claims, secret),
		'Bearer ' + sign({ sub: String(id) }),
		'Bearer ' + sign({ ...claims, sub: id + 'x' }),
		'Bearer ' + sign({ ...claims, sub: '2147483648' }),
		'Bearer ' + sign({ ...claims, sub: '2147483647' }),
	]) {
		await request(app)
			.get('/api/auth/me')
			.set('Authorization', header)
			.expect(401, { error: { message: 'Unauthorized' } });
	}
});

test('auth endpoints reject unexpected query fields', async () => {
	const { token } = await login();
	await request(app)
		.post('/api/auth/login?id=1')
		.send({ email, password })
		.expect(400);
	await request(app)
		.get('/api/auth/me?id=1')
		.auth(token, { type: 'bearer' })
		.expect(400);
});

test.each(['constructor', 'toString', '__proto__'])(
	'login rejects an unexpected %s field',
	async (field) => {
		await request(app)
			.post('/api/auth/login')
			.send({ email, [field]: 'extra', password })
			.expect(400, { error: { message: 'Validation failed' } });
	},
);

test('me rejects unexpected body fields even with a valid token', async () => {
	const { token } = await login();
	await request(app)
		.get('/api/auth/me')
		.auth(token, { type: 'bearer' })
		.send({ constructor: 'extra' })
		.expect(400, { error: { message: 'Validation failed' } });
});
