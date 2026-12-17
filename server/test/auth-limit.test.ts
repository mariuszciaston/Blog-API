import request from 'supertest';
import { test, vi } from 'vitest';

import { prisma } from '../src/lib/prisma.js';
import { createAuthor, readToken } from './auth-helpers.js';

test('configured token lifetime and login limit apply to sign-in', async ({
	onTestFinished,
}) => {
	vi.stubEnv('LOGIN_RATE_LIMIT_MAX', '2');
	vi.stubEnv('JWT_EXPIRES_IN', '5m');
	onTestFinished(() => {
		vi.unstubAllEnvs();
	});
	const { app } = await import('../src/app.js');
	const email = 'limited@example.test';
	const password = 'secret';
	const { id } = await createAuthor(email, password);
	onTestFinished(async () => {
		await prisma.author.delete({ where: { id } });
		await prisma.$disconnect();
	});
	const login = (password: string) =>
		request(app).post('/api/auth/login').send({ email, password });
	const startedAt = Date.now();
	const response = await login(password).expect(200);
	const { token } = readToken(response, startedAt, 300);
	await login('wrong').expect(401);
	await login(password).expect(429, {
		error: { message: 'Too many login attempts' },
	});
	await request(app)
		.get('/api/auth/me')
		.auth(token, { type: 'bearer' })
		.expect(200);
});
