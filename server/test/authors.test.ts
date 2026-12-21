import bcrypt from 'bcryptjs';
import { spawnSync } from 'node:child_process';
import request from 'supertest';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAuthor } from './auth-helpers.js';

const email = 'alex@example.test';
const password = '  exact password  ';

function author(action: string, ...answers: string[]) {
	const { status, stderr, stdout } = spawnSync(
		process.execPath,
		['--import', 'tsx', 'src/authors/cli.ts', action],
		{ encoding: 'utf8', input: answers.join('\n') + '\n' },
	);
	return { output: stdout + stderr, status };
}

function authors() {
	return prisma.author.findMany({ orderBy: { id: 'asc' } });
}

beforeEach(async () => {
	if (await prisma.author.count()) {
		throw new Error('Author tests require an empty Author table in blog_test.');
	}
	return async () => {
		const where = {
			email: { in: [email, 'other@example.test', 'new@example.test'] },
		};
		await prisma.post.deleteMany({ where: { author: where } });
		await prisma.author.deleteMany({ where });
	};
});
afterAll(async () => prisma.$disconnect());

test('creates an author with normalized email and the exact password', async () => {
	const { output, status } = author(
		'create',
		'Alex',
		' Alex@Example.TEST ',
		password,
	);
	expect(status).toBe(0);
	const created = await prisma.author.findUniqueOrThrow({ where: { email } });
	expect(created.name).toBe('Alex');
	expect(await bcrypt.compare(password, created.passwordHash)).toBe(true);
	expect(output).not.toContain(password.trim());
	expect(output).not.toContain(created.passwordHash);
});

test('updates only the selected author and preserves credentials across reseeding', async () => {
	const other = 'other@example.test';
	expect(author('create', 'Alex', email, password).status).toBe(0);
	expect(author('create', 'Alex', other, password).status).toBe(0);
	const [original, untouched] = await authors();

	expect(author('rename', ' Alex@Example.TEST ', 'A'.repeat(50)).status).toBe(
		0,
	);
	expect(author('email', email, ' New@Example.TEST ').status).toBe(0);
	const seed = spawnSync(
		process.execPath,
		['--import', 'tsx', 'prisma/seed.ts'],
		{
			env: {
				...process.env,
				SEED_AUTHOR_EMAIL: email,
				SEED_AUTHOR_PASSWORD: password,
			},
		},
	);
	expect(seed.status).toBe(0);
	expect(await authors()).toEqual([
		{ ...original, email: 'new@example.test', name: 'A'.repeat(50) },
		untouched,
	]);
}, 15000);

test('rejects duplicate emails and unknown authors without changing accounts', async () => {
	expect(author('create', 'Alex', email, password).status).toBe(0);
	expect(author('create', 'Alex', 'other@example.test', password).status).toBe(
		0,
	);
	const original = await authors();
	for (const result of [
		author('create', 'Someone', ' ALEX@example.test ', password),
		author('email', 'other@example.test', ' ALEX@example.test '),
	]) {
		expect(result.status).toBe(1);
		expect(result.output).toContain('already in use');
		expect(result.output).not.toContain(password.trim());
		for (const account of original)
			expect(result.output).not.toContain(account.passwordHash);
	}
	expect(author('rename', 'missing@example.test', 'Someone').status).toBe(1);
	expect(await authors()).toEqual(original);
}, 15000);

test('rejects invalid names on creation and update', async () => {
	for (const name of ['   ', 'a'.repeat(51)]) {
		expect(author('create', name, email, password).status).toBe(1);
	}
	expect(await prisma.author.count()).toBe(0);
	expect(author('create', 'Alex', email, password).status).toBe(0);
	const original = await prisma.author.findFirstOrThrow();
	for (const name of ['   ', 'a'.repeat(51)]) {
		expect(author('rename', email, name).status).toBe(1);
	}
	expect(author('email', email, '   ').status).toBe(1);
	expect(await prisma.author.findMany()).toEqual([original]);
}, 15000);

test('rejects missing credentials and passwords bcrypt would truncate', async () => {
	expect(author('create', 'Alex', '  ', password).status).toBe(1);
	expect(author('create', 'Alex', email, '').status).toBe(1);
	expect(author('create', 'Alex', email, 'ą'.repeat(37)).status).toBe(1);
	expect(await prisma.author.count()).toBe(0);
});

function login(email: string, password: string) {
	return request(app).post('/api/auth/login').send({ email, password });
}

function profile(token: string) {
	return request(app)
		.get('/api/auth/me')
		.set('Authorization', 'Bearer ' + token);
}

async function signIn(email: string, password: string) {
	const response = await login(email, password).expect(200);
	return (response.body as { data: { token: string } }).data.token;
}

test('reset replaces the exact password and revokes only this author’s earlier tokens', async () => {
	const other = 'other@example.test';
	await createAuthor(email, password, 2);
	await createAuthor(other, password);
	const first = await signIn(email, password);
	// JWT timestamps have second precision.
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(Date.now() + 1000);
	try {
		const second = await signIn(email, password);
		expect(second).not.toBe(first);
		const unaffected = await signIn(other, password);
		await profile(first).expect(200);
		await profile(second).expect(200);

		const replacement = '  new pässword  ';
		const { output, status } = author(
			'reset-password',
			' Alex@Example.TEST ',
			replacement,
		);
		expect(status).toBe(0);
		expect(output).not.toContain(replacement.trim());
		expect(output).not.toMatch(/\$2[aby]\$/);
		await login(email, password).expect(401);
		await login(email, replacement.trim()).expect(401);
		await profile(first).expect(401);
		await profile(second).expect(401);
		await profile(unaffected).expect(200);
		await profile(await signIn(email, replacement)).expect(200);
	} finally {
		vi.useRealTimers();
	}
}, 15000);

test('a rejected reset preserves the password and existing session', async () => {
	await createAuthor(email, password);
	const token = await signIn(email, password);
	const oversized = 'ą'.repeat(37);
	const { output, status } = author('reset-password', email, oversized);
	expect(status).toBe(1);
	expect(output).toContain('1–72 UTF-8 bytes');
	expect(output).not.toContain(oversized);
	await login(email, password).expect(200);
	await profile(token).expect(200);
});
