import bcrypt from 'bcryptjs';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeEach, expect, test } from 'vitest';

import { prisma } from '../src/lib/prisma.js';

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
		await prisma.author.deleteMany({
			where: {
				email: { in: [email, 'other@example.test', 'new@example.test'] },
			},
		});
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
