import request from 'supertest';
import { afterAll, afterEach, expect, test } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAuthor } from './auth-helpers.js';

const authors: number[] = [];
const draft = {
	content: '  Opening\r\n\nSecond paragraph\n',
	title: 'First post',
};

async function signIn(email = 'writer@example.test') {
	const password = 'password';
	const { id } = await createAuthor(email, password);
	authors.push(id);
	const response = await request(app)
		.post('/api/auth/login')
		.send({ email, password })
		.expect(200);
	const { token } = (response.body as { data: { token: string } }).data;
	return { id, token };
}

afterEach(async () => {
	await prisma.post.deleteMany({ where: { authorId: { in: authors } } });
	await prisma.author.deleteMany({ where: { id: { in: authors } } });
	authors.length = 0;
});

afterAll(async () => prisma.$disconnect());

async function save(token: string, input = draft) {
	const response = await request(app)
		.post('/api/posts')
		.auth(token, { type: 'bearer' })
		.send(input)
		.expect(201);
	return (
		response.body as {
			data: { createdAt: string; id: number; updatedAt: string };
		}
	).data;
}

test('saving creates a private draft with the original paragraphs', async () => {
	const author = await signIn();
	const post = await save(author.token);
	expect(post.id).toBeGreaterThan(0);
	expect(new Date(post.createdAt).toISOString()).toBe(post.createdAt);
	expect(new Date(post.updatedAt).toISOString()).toBe(post.updatedAt);
	expect(post).toMatchObject({
		...draft,
		authorId: author.id,
		published: false,
		publishedAt: null,
		version: 1,
	});
});

test('only the author can reopen a draft', async () => {
	const owner = await signIn();
	const other = await signIn('other@example.test');
	const post = await save(owner.token);
	const path = '/api/me/posts/' + post.id;
	await request(app)
		.get(path)
		.auth(owner.token, { type: 'bearer' })
		.expect(200, { data: post });
	await request(app)
		.get(path)
		.auth(other.token, { type: 'bearer' })
		.expect(404, { error: { message: 'Not found' } });
	await request(app)
		.get(path + 'x')
		.auth(owner.token, { type: 'bearer' })
		.expect(400);
});

test('the dashboard lists only owned posts by latest update, including published posts', async () => {
	const owner = await signIn();
	const other = await signIn('other@example.test');
	const updatedAt = new Date('2100-01-02T00:00:00Z');
	const published = await prisma.post.create({
		data: {
			authorId: owner.id,
			content: 'Article',
			createdAt: new Date('2025-01-01T00:00:00Z'),
			published: true,
			publishedAt: updatedAt,
			title: 'Published',
			updatedAt,
		},
	});
	const post = await save(owner.token);
	await request(app)
		.get('/api/me/posts')
		.auth(other.token, { type: 'bearer' })
		.expect(200, { data: [] });
	await save(other.token);
	await request(app)
		.get('/api/me/posts')
		.auth(owner.token, { type: 'bearer' })
		.expect(200, {
			data: [
				{
					commentCount: 0,
					id: published.id,
					published: true,
					title: 'Published',
					updatedAt: updatedAt.toISOString(),
					version: 1,
				},
				{
					commentCount: 0,
					id: post.id,
					published: false,
					title: draft.title,
					updatedAt: post.updatedAt,
					version: 1,
				},
			],
		});
});

test('invalid input and server-managed fields never create drafts', async () => {
	const { token } = await signIn();
	for (const fields of [
		{ title: undefined },
		{ title: ' \t' },
		{ title: 1 },
		{ title: 'a'.repeat(201) },
		{ content: undefined },
		{ content: '\n ' },
		{ content: ['text'] },
		{ content: 'a\0b' },
		{ content: 'a'.repeat(100001) },
		{ authorId: 1 },
		{ id: 2 },
		{ published: true },
		{ publishedAt: null },
		{ createdAt: '2025-01-01' },
		{ updatedAt: '2025-01-01' },
		{ version: 3 },
		{ extra: true },
	]) {
		await request(app)
			.post('/api/posts')
			.auth(token, { type: 'bearer' })
			.send({ ...draft, ...fields })
			.expect(400, { error: { message: 'Validation failed' } });
	}
	await request(app)
		.get('/api/me/posts')
		.auth(token, { type: 'bearer' })
		.expect(200, { data: [] });
});

test('maximum-length Unicode title and content round-trip intact', async () => {
	const { token } = await signIn();
	const input = { content: '🌱'.repeat(100_000), title: '🌱'.repeat(200) };
	const post = await save(token, input);
	const response = await request(app)
		.get('/api/me/posts/' + post.id)
		.auth(token, { type: 'bearer' })
		.expect(200);
	expect(response.body).toMatchObject({ data: input });
});

test('all private post operations require authentication', async () => {
	await request(app).post('/api/posts').send(draft).expect(401);
	await request(app).get('/api/me/posts').expect(401);
	await request(app).get('/api/me/posts/1').expect(401);
});

test('a maximum draft also fits when JSON escapes every Unicode character', async () => {
	const { token } = await signIn();
	const title = '\\ud83c\\udf31'.repeat(200);
	const content = '\\ud83c\\udf31'.repeat(100_000);
	await request(app)
		.post('/api/posts')
		.auth(token, { type: 'bearer' })
		.type('json')
		.send('{"title":"' + title + '","content":"' + content + '"}')
		.expect(201);
});
