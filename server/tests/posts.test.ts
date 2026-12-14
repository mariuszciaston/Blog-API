import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import { createPost, createUser, resetDatabase } from './helpers.js';

const alice = {
	email: 'alice@example.com',
	name: 'Alice',
	password: 'alice-password',
};

function expectErrorEnvelope(body: unknown): void {
	const envelope = body as { error?: { message?: unknown } };

	expect(typeof envelope.error?.message).toBe('string');
}

describe('GET /api/posts', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
	});

	it('returns only published posts, newest first, with author and ISO timestamps', async () => {
		const olderPost = await createPost({
			authorId: aliceUser.id,
			content: 'Older content',
			createdAt: new Date('2026-01-01T10:00:00.000Z'),
			published: true,
			title: 'Older post',
			updatedAt: new Date('2026-01-02T10:00:00.000Z'),
		});
		const newerPost = await createPost({
			authorId: aliceUser.id,
			content: 'Newer content',
			createdAt: new Date('2026-01-03T10:00:00.000Z'),
			published: true,
			title: 'Newer post',
			updatedAt: new Date('2026-01-04T10:00:00.000Z'),
		});
		await createPost({
			authorId: aliceUser.id,
			content: 'Draft content',
			createdAt: new Date('2026-01-05T10:00:00.000Z'),
			published: false,
			title: 'Draft post',
		});

		const response = await request(app).get('/api/posts');

		expect(response.status).toBe(200);
		expect(response.body).toEqual([
			{
				author: { id: aliceUser.id, name: alice.name },
				content: 'Newer content',
				createdAt: '2026-01-03T10:00:00.000Z',
				id: newerPost.id,
				published: true,
				title: 'Newer post',
				updatedAt: '2026-01-04T10:00:00.000Z',
			},
			{
				author: { id: aliceUser.id, name: alice.name },
				content: 'Older content',
				createdAt: '2026-01-01T10:00:00.000Z',
				id: olderPost.id,
				published: true,
				title: 'Older post',
				updatedAt: '2026-01-02T10:00:00.000Z',
			},
		]);
		expect(JSON.stringify(response.body)).not.toContain(alice.email);
		expect(JSON.stringify(response.body)).not.toContain('passwordHash');
	});

	it('returns an empty list when only drafts exist', async () => {
		await createPost({
			authorId: aliceUser.id,
			content: 'Draft content',
			published: false,
			title: 'Draft post',
		});

		const response = await request(app).get('/api/posts');

		expect(response.status).toBe(200);
		expect(response.body).toEqual([]);
	});
});

describe('GET /api/posts/:postId', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
	});

	it('returns a published post by identifier', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Published content',
			createdAt: new Date('2026-01-01T10:00:00.000Z'),
			published: true,
			title: 'Published post',
			updatedAt: new Date('2026-01-02T10:00:00.000Z'),
		});

		const response = await request(app).get(`/api/posts/${post.id}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			author: { id: aliceUser.id, name: alice.name },
			content: 'Published content',
			createdAt: '2026-01-01T10:00:00.000Z',
			id: post.id,
			published: true,
			title: 'Published post',
			updatedAt: '2026-01-02T10:00:00.000Z',
		});
		expect(JSON.stringify(response.body)).not.toContain(alice.email);
		expect(JSON.stringify(response.body)).not.toContain('passwordHash');
	});

	it('returns the same 404 for a draft and a missing post', async () => {
		const draft = await createPost({
			authorId: aliceUser.id,
			content: 'Draft content',
			published: false,
			title: 'Draft post',
		});

		const draftResponse = await request(app).get(`/api/posts/${draft.id}`);
		const missingResponse = await request(app).get('/api/posts/999999');

		expect(draftResponse.status).toBe(404);
		expect(missingResponse.status).toBe(404);
		expect(draftResponse.body).toEqual(missingResponse.body);
		expectErrorEnvelope(draftResponse.body);
	});

	it.each(['abc', '0', '-1', '1.5', '2147483648'])(
		'rejects the malformed identifier %s with 400',
		async (postId) => {
			const response = await request(app).get(`/api/posts/${postId}`);

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);
});
