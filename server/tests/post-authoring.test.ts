import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import {
	alice,
	bob,
	createPost,
	createUser,
	expectErrorEnvelope,
	loginToken,
	resetDatabase,
} from './helpers.js';

interface PostResponse {
	author: { id: number; name: string };
	content: string;
	createdAt: string;
	id: number;
	published: boolean;
	title: string;
	updatedAt: string;
}

describe('POST /api/posts', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
	});

	it('requires authentication', async () => {
		const response = await request(app)
			.post('/api/posts')
			.send({ content: 'Post content', title: 'Post title' });

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('creates a draft attributed to the caller, trimmed', async () => {
		const token = await loginToken(alice);

		const response = await request(app)
			.post('/api/posts')
			.set('Authorization', `Bearer ${token}`)
			.send({ content: '  Post content  ', title: '  Post title  ' });

		expect(response.status).toBe(201);
		const body = response.body as PostResponse;

		expect(body).toMatchObject({
			author: { id: aliceUser.id, name: alice.name },
			content: 'Post content',
			published: false,
			title: 'Post title',
		});
		expect(typeof body.id).toBe('number');
		expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt);
		expect(new Date(body.updatedAt).toISOString()).toBe(body.updatedAt);
		expect(JSON.stringify(body)).not.toContain(alice.email);
		expect(body).not.toHaveProperty('passwordHash');
	});

	const forbiddenFields: [string, string, unknown][] = [
		['author', 'author', 'Bob'],
		['authorId', 'authorId', 42],
		['published true', 'published', true],
		['published false', 'published', false],
		['__proto__', '__proto__', 'polluted'],
	];

	it.each(forbiddenFields)(
		'rejects the %s field and creates nothing',
		async (_label, field, value) => {
			const token = await loginToken(alice);

			const response = await request(app)
				.post('/api/posts')
				.set('Authorization', `Bearer ${token}`)
				.send({
					content: 'Post content',
					[field]: value,
					title: 'Post title',
				});

			expect(response.status).toBe(400);
			expect(response.body).toEqual({
				error: {
					fields: { [field]: `${field} cannot be set by the client.` },
					message: 'Validation failed.',
				},
			});
			expect(await prisma.post.count()).toBe(0);
		},
	);

	const invalidBodies: [
		string,
		Record<string, unknown>,
		Record<string, string>,
	][] = [
		[
			'a missing title',
			{ content: 'Post content' },
			{ title: 'Title is required.' },
		],
		[
			'a non-string title',
			{ content: 'Post content', title: 42 },
			{ title: 'Title must be a string.' },
		],
		[
			'a blank title',
			{ content: 'Post content', title: '   ' },
			{ title: 'Title is required.' },
		],
		[
			'a missing content',
			{ title: 'Post title' },
			{ content: 'Content is required.' },
		],
		[
			'a non-string content',
			{ content: [], title: 'Post title' },
			{ content: 'Content must be a string.' },
		],
		[
			'a blank content',
			{ content: '\n\t', title: 'Post title' },
			{ content: 'Content is required.' },
		],
		[
			'a title over 200 characters',
			{ content: 'Post content', title: 't'.repeat(201) },
			{ title: 'Title must be at most 200 characters.' },
		],
		[
			'content over 10000 characters',
			{ content: 'c'.repeat(10_001), title: 'Post title' },
			{ content: 'Content must be at most 10000 characters.' },
		],
	];

	it.each(invalidBodies)(
		'rejects %s with field details and creates nothing',
		async (_label, body, fields) => {
			const token = await loginToken(alice);

			const response = await request(app)
				.post('/api/posts')
				.set('Authorization', `Bearer ${token}`)
				.send(body);

			expect(response.status).toBe(400);
			expect(response.body).toEqual({
				error: { fields, message: 'Validation failed.' },
			});
			expect(await prisma.post.count()).toBe(0);
		},
	);

	it('rejects a non-object body', async () => {
		const token = await loginToken(alice);

		const response = await request(app)
			.post('/api/posts')
			.set('Authorization', `Bearer ${token}`)
			.send([]);

		expect(response.status).toBe(400);
		expect(response.body).toEqual({
			error: {
				fields: { body: 'Request body must be a JSON object.' },
				message: 'Validation failed.',
			},
		});
		expect(await prisma.post.count()).toBe(0);
	});

	it('accepts titles and content at their length limits', async () => {
		const token = await loginToken(alice);
		const title = 't'.repeat(200);
		const content = 'c'.repeat(10_000);

		const response = await request(app)
			.post('/api/posts')
			.set('Authorization', `Bearer ${token}`)
			.send({ content, title });

		expect(response.status).toBe(201);
		const body = response.body as PostResponse;
		expect(body.title).toBe(title);
		expect(body.content).toBe(content);
	});

	it('keeps the created draft out of public reading', async () => {
		const token = await loginToken(alice);

		const created = await request(app)
			.post('/api/posts')
			.set('Authorization', `Bearer ${token}`)
			.send({ content: 'Draft content', title: 'Draft post' });

		expect(created.status).toBe(201);
		const createdBody = created.body as PostResponse;

		const publicList = await request(app).get('/api/posts');
		const publicRead = await request(app).get(`/api/posts/${createdBody.id}`);

		expect(publicList.status).toBe(200);
		expect(publicList.body).toEqual([]);
		expect(publicRead.status).toBe(404);
		expectErrorEnvelope(publicRead.body);
	});
});

describe('GET /api/posts/mine', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;
	let bobUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
		bobUser = await createUser(bob);
	});

	it('requires authentication', async () => {
		const response = await request(app).get('/api/posts/mine');

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('returns an empty list when the caller has no posts', async () => {
		const token = await loginToken(alice);

		const response = await request(app)
			.get('/api/posts/mine')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual([]);
	});

	it('returns the caller posts, drafts and published, newest first', async () => {
		const older = await createPost({
			authorId: aliceUser.id,
			content: 'Older content',
			createdAt: new Date('2026-01-01T10:00:00.000Z'),
			published: true,
			title: 'Older published post',
			updatedAt: new Date('2026-01-02T10:00:00.000Z'),
		});
		const newerDraft = await createPost({
			authorId: aliceUser.id,
			content: 'Draft content',
			createdAt: new Date('2026-01-03T10:00:00.000Z'),
			published: false,
			title: 'Newer draft post',
			updatedAt: new Date('2026-01-04T10:00:00.000Z'),
		});
		await createPost({
			authorId: bobUser.id,
			content: 'Bob content',
			createdAt: new Date('2026-01-05T10:00:00.000Z'),
			published: true,
			title: 'Bob published post',
		});
		await createPost({
			authorId: bobUser.id,
			content: 'Bob draft content',
			createdAt: new Date('2026-01-06T10:00:00.000Z'),
			published: false,
			title: 'Bob draft post',
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.get('/api/posts/mine')
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual([
			{
				author: { id: aliceUser.id, name: alice.name },
				content: 'Draft content',
				createdAt: '2026-01-03T10:00:00.000Z',
				id: newerDraft.id,
				published: false,
				title: 'Newer draft post',
				updatedAt: '2026-01-04T10:00:00.000Z',
			},
			{
				author: { id: aliceUser.id, name: alice.name },
				content: 'Older content',
				createdAt: '2026-01-01T10:00:00.000Z',
				id: older.id,
				published: true,
				title: 'Older published post',
				updatedAt: '2026-01-02T10:00:00.000Z',
			},
		]);
		expect(JSON.stringify(response.body)).not.toContain('Bob');
	});
});
