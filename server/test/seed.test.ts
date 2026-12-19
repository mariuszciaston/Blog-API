import bcrypt from 'bcryptjs';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeEach, expect, test } from 'vitest';

import posts from '../prisma/posts.json' with { type: 'json' };
import { prisma } from '../src/lib/prisma.js';

const firstEmail = 'first@example.test';
const changedEmail = 'changed@example.test';
const otherEmail = 'other@example.test';
const password = '  exact password  ';
const seededEmails = [
	'mariusz@example.test',
	firstEmail,
	changedEmail,
	otherEmail,
];

function seed(email: string, password: string) {
	const { status, stderr, stdout } = spawnSync(
		process.execPath,
		['--import', 'tsx', 'prisma/seed.ts'],
		{
			encoding: 'utf8',
			env: {
				...process.env,
				SEED_AUTHOR_EMAIL: email,
				SEED_AUTHOR_PASSWORD: password,
			},
		},
	);
	return { output: stdout + stderr, status };
}

beforeEach(async () => {
	if (await prisma.author.count()) {
		throw new Error('Seed tests require an empty Author table in blog_test.');
	}

	return async () => {
		await prisma.post.deleteMany({
			where: { author: { email: { in: seededEmails } } },
		});
		await prisma.author.deleteMany({
			where: { email: { in: seededEmails } },
		});
	};
});
afterAll(async () => prisma.$disconnect());

test('seeds Mariusz with normalized email, the exact password and published posts', async () => {
	const { output, status } = seed('  Mariusz@Example.TEST ', password);
	expect(status).toBe(0);
	const authors = await prisma.author.findMany();
	expect(authors).toHaveLength(1);
	const [author] = authors;
	expect(author).toMatchObject({
		email: 'mariusz@example.test',
		name: 'Mariusz',
		tokenVersion: 0,
	});
	expect(await bcrypt.compare(password, author.passwordHash)).toBe(true);
	expect(output).not.toContain(password.trim());
	expect(output).not.toContain(author.passwordHash);
	expect(
		await prisma.post.findMany({
			orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
			select: { content: true, title: true },
			where: {
				authorId: author.id,
				published: true,
				publishedAt: { not: null },
			},
		}),
	).toEqual(posts);
});

test('repeating the seed preserves the original credentials even after an email change', async () => {
	expect(seed(firstEmail, password).status).toBe(0);
	const original = await prisma.author.findFirstOrThrow();
	expect(seed(firstEmail, 'replacement').status).toBe(0);
	expect(await prisma.author.findMany()).toEqual([original]);

	const updated = await prisma.author.update({
		data: { email: changedEmail },
		where: { email: firstEmail },
	});
	expect(seed(firstEmail, password).status).toBe(0);
	expect(await prisma.author.findMany()).toEqual([updated]);
	expect(await prisma.post.count()).toBe(posts.length);
});

test('seeds posts for an existing author without requiring credentials', async () => {
	const author = await prisma.author.create({
		data: {
			email: otherEmail,
			name: 'Other',
			passwordHash: 'unused',
		},
	});
	expect(seed('', '').status).toBe(0);
	expect(await prisma.author.findMany()).toEqual([author]);
	expect(await prisma.post.count({ where: { authorId: author.id } })).toBe(
		posts.length,
	);
});

test('adds only missing posts and preserves an existing draft', async () => {
	const author = await prisma.author.create({
		data: {
			email: firstEmail,
			name: 'Writer',
			passwordHash: 'unused',
		},
	});
	const draft = await prisma.post.create({
		data: {
			authorId: author.id,
			content: 'Edited draft',
			title: posts[0].title,
		},
	});

	expect(seed(firstEmail, password).status).toBe(0);
	expect(await prisma.post.count()).toBe(posts.length);
	expect(await prisma.post.findUnique({ where: { id: draft.id } })).toEqual(
		draft,
	);
});

test.each([
	['   ', password, 'SEED_AUTHOR_EMAIL'],
	[firstEmail, '', 'SEED_AUTHOR_PASSWORD'],
	[firstEmail, 'ą'.repeat(36) + 'x', '72 UTF-8 bytes'],
])(
	'rejects invalid seed credentials (case %#)',
	async (email, inputPassword, expectedDiagnostic) => {
		const { output, status } = seed(email, inputPassword);
		expect(status).toBe(1);
		expect(output).toContain(expectedDiagnostic);
		if (inputPassword) expect(output).not.toContain(inputPassword.trim());
		expect(await prisma.author.count()).toBe(0);
	},
);
