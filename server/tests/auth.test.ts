import jwt, { type JwtPayload } from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { createUser, resetDatabase } from './helpers.js';

const alice = {
	email: 'alice@example.com',
	name: 'Alice',
	password: 'alice-password',
};

function expectErrorEnvelope(body: unknown): void {
	const envelope = body as { error?: { message?: unknown } };

	expect(typeof envelope.error?.message).toBe('string');
}

async function loginToken(email: string, password: string): Promise<string> {
	const response = await request(app)
		.post('/api/auth/login')
		.send({ email, password });

	expect(response.status).toBe(200);

	const body = response.body as { token?: unknown };

	if (typeof body.token !== 'string') {
		throw new Error('Expected a token.');
	}

	return body.token;
}

describe('POST /api/auth/login', () => {
	beforeEach(async () => {
		await resetDatabase();
		await createUser(alice);
	});

	it('returns a seven-day token for valid credentials', async () => {
		const token = await loginToken(alice.email, alice.password);
		const payload = jwt.decode(token) as JwtPayload;
		const user = await prisma.user.findUniqueOrThrow({
			where: { email: alice.email },
		});
		const issuedAt = payload.iat ?? 0;
		const expiresAt = payload.exp ?? 0;

		expect(payload.sub).toBe(String(user.id));
		expect(expiresAt - issuedAt).toBe(7 * 24 * 60 * 60);
	});

	it('rejects an unknown email and a wrong password with the same 401 envelope', async () => {
		const unknownEmail = await request(app)
			.post('/api/auth/login')
			.send({ email: 'nobody@example.com', password: alice.password });
		const wrongPassword = await request(app)
			.post('/api/auth/login')
			.send({ email: alice.email, password: 'wrong-password' });

		expect(unknownEmail.status).toBe(401);
		expect(wrongPassword.status).toBe(401);
		expect(unknownEmail.body).toEqual(wrongPassword.body);
		expectErrorEnvelope(unknownEmail.body);
	});

	it('rejects a login request without credentials', async () => {
		const response = await request(app)
			.post('/api/auth/login')
			.send({ email: alice.email });

		expect(response.status).toBe(400);
		expectErrorEnvelope(response.body);
	});
});

describe('GET /api/auth/me', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
	});

	it('returns the caller profile without a password hash', async () => {
		const token = await loginToken(alice.email, alice.password);
		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			email: alice.email,
			id: aliceUser.id,
			name: alice.name,
		});
		expect(response.body).not.toHaveProperty('passwordHash');
	});

	it('rejects a request without a token', async () => {
		const response = await request(app).get('/api/auth/me');

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it.each(['Bearer', 'Bearer ', 'Basic abc', 'Bearer a b', 'token abc'])(
		'rejects the malformed authorization header %s',
		async (header) => {
			const response = await request(app)
				.get('/api/auth/me')
				.set('Authorization', header);

			expect(response.status).toBe(401);
			expectErrorEnvelope(response.body);
		},
	);

	it('rejects an expired token signed with the same secret', async () => {
		const token = jwt.sign({}, env.jwtSecret, {
			expiresIn: '-1s',
			subject: String(aliceUser.id),
		});
		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('rejects a token without an expiry', async () => {
		const token = jwt.sign({}, env.jwtSecret, {
			subject: String(aliceUser.id),
		});
		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('rejects a token that outlives seven days', async () => {
		const token = jwt.sign({}, env.jwtSecret, {
			expiresIn: '8d',
			subject: String(aliceUser.id),
		});
		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('rejects a token whose subject is not a user identifier', async () => {
		const token = jwt.sign({}, env.jwtSecret, {
			expiresIn: '1h',
			subject: 'not-a-user-id',
		});
		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('rejects a token signed with a different secret', async () => {
		const token = jwt.sign({}, 'not-the-configured-secret', {
			expiresIn: '1h',
			subject: String(aliceUser.id),
		});
		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(401);
	});

	it('rejects a token whose user no longer exists', async () => {
		const token = await loginToken(alice.email, alice.password);

		await prisma.user.delete({ where: { id: aliceUser.id } });

		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(401);
	});

	it('resolves the user from the database instead of trusting token claims', async () => {
		const bob = await createUser({
			email: 'bob@example.com',
			name: 'Bob',
			password: 'bob-password',
		});
		const token = jwt.sign(
			{ email: bob.email, name: bob.name },
			env.jwtSecret,
			{ expiresIn: '1h', subject: String(aliceUser.id) },
		);
		const response = await request(app)
			.get('/api/auth/me')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			email: alice.email,
			id: aliceUser.id,
			name: alice.name,
		});
	});
});
