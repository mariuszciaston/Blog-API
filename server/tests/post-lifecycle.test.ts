import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import {
	alice,
	bob,
	createPost,
	createUser,
	expectErrorEnvelope,
	loginToken,
	malformedPostIds,
	PostResponse,
	resetDatabase,
} from './helpers.js';

describe('PUT /api/posts/:postId', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;
	let bobUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
		bobUser = await createUser(bob);
	});

	it('requires authentication', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Original content',
			title: 'Original title',
		});

		const response = await request(app)
			.put(`/api/posts/${post.id}`)
			.send({ content: 'Updated content', title: 'Updated title' });

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('updates the title and content of an own post, trimmed', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Original content',
			published: true,
			title: 'Original title',
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.put(`/api/posts/${post.id}`)
			.set('Authorization', `Bearer ${token}`)
			.send({ content: '  Updated content  ', title: '  Updated title  ' });

		expect(response.status).toBe(200);
		const body = response.body as PostResponse;
		expect(body).toMatchObject({
			author: { id: aliceUser.id, name: alice.name },
			content: 'Updated content',
			id: post.id,
			published: true,
			title: 'Updated title',
		});
		expect(body.createdAt).toBe(post.createdAt.toISOString());
		expect(new Date(body.updatedAt).toISOString()).toBe(body.updatedAt);
	});

	it.each([
		['author', 'Bob'],
		['authorId', 42],
		['published', true],
		['published', false],
	])(
		'rejects the %s field with 400 and changes nothing',
		async (field, value) => {
			const post = await createPost({
				authorId: aliceUser.id,
				content: 'Original content',
				published: false,
				title: 'Original title',
			});
			const token = await loginToken(alice);

			const response = await request(app)
				.put(`/api/posts/${post.id}`)
				.set('Authorization', `Bearer ${token}`)
				.send({
					content: 'Updated content',
					[field]: value,
					title: 'Updated title',
				});

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
			expect(
				(response.body as { error: { fields: unknown } }).error.fields,
			).toEqual({
				[field]: `${field} cannot be set by the client.`,
			});

			const mine = await request(app)
				.get('/api/posts/mine')
				.set('Authorization', `Bearer ${token}`);

			expect(mine.body).toEqual([
				expect.objectContaining({
					content: 'Original content',
					published: false,
					title: 'Original title',
				}),
			]);
		},
	);

	it('returns 404 for a missing post', async () => {
		const token = await loginToken(alice);

		const response = await request(app)
			.put('/api/posts/999999')
			.set('Authorization', `Bearer ${token}`)
			.send({ content: 'Updated content', title: 'Updated title' });

		expect(response.status).toBe(404);
		expectErrorEnvelope(response.body);
	});

	it("returns 403 for another author's published post and changes nothing", async () => {
		const post = await createPost({
			authorId: bobUser.id,
			content: 'Bob content',
			published: true,
			title: 'Bob title',
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.put(`/api/posts/${post.id}`)
			.set('Authorization', `Bearer ${token}`)
			.send({ content: 'Hijacked content', title: 'Hijacked title' });

		expect(response.status).toBe(403);
		expectErrorEnvelope(response.body);

		const publicRead = await request(app).get(`/api/posts/${post.id}`);

		expect(publicRead.body).toMatchObject({
			content: 'Bob content',
			title: 'Bob title',
		});
	});

	it("returns the same 404 for another author's draft as for a missing post", async () => {
		const draft = await createPost({
			authorId: bobUser.id,
			content: 'Bob draft content',
			published: false,
			title: 'Bob draft',
		});
		const token = await loginToken(alice);

		const draftResponse = await request(app)
			.put(`/api/posts/${draft.id}`)
			.set('Authorization', `Bearer ${token}`)
			.send({ content: 'Hijacked content', title: 'Hijacked title' });
		const missingResponse = await request(app)
			.put('/api/posts/999999')
			.set('Authorization', `Bearer ${token}`)
			.send({ content: 'Hijacked content', title: 'Hijacked title' });

		expect(draftResponse.status).toBe(404);
		expect(draftResponse.body).toEqual(missingResponse.body);

		const bobToken = await loginToken(bob);
		const mine = await request(app)
			.get('/api/posts/mine')
			.set('Authorization', `Bearer ${bobToken}`);

		expect(mine.body).toEqual([
			expect.objectContaining({
				content: 'Bob draft content',
				title: 'Bob draft',
			}),
		]);
	});

	it.each(malformedPostIds)(
		'rejects the malformed identifier %s with 400',
		async (postId) => {
			const token = await loginToken(alice);

			const response = await request(app)
				.put(`/api/posts/${postId}`)
				.set('Authorization', `Bearer ${token}`)
				.send({ content: 'Updated content', title: 'Updated title' });

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);
});

describe('DELETE /api/posts/:postId', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;
	let bobUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
		bobUser = await createUser(bob);
	});

	it('requires authentication', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Original content',
			title: 'Original title',
		});

		const response = await request(app).delete(`/api/posts/${post.id}`);

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);

		const mine = await request(app)
			.get('/api/posts/mine')
			.set('Authorization', `Bearer ${await loginToken(alice)}`);

		expect(mine.body).toHaveLength(1);
	});

	it('deletes an own post and returns 204', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Original content',
			published: true,
			title: 'Original title',
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/${post.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(204);
		expect(response.text).toBe('');

		const mine = await request(app)
			.get('/api/posts/mine')
			.set('Authorization', `Bearer ${token}`);

		expect(mine.body).toEqual([]);
	});

	it('returns 404 for a missing post', async () => {
		const response = await request(app)
			.delete('/api/posts/999999')
			.set('Authorization', `Bearer ${await loginToken(alice)}`);

		expect(response.status).toBe(404);
		expectErrorEnvelope(response.body);
	});

	it("returns 403 for another author's published post and keeps it", async () => {
		const post = await createPost({
			authorId: bobUser.id,
			content: 'Bob content',
			published: true,
			title: 'Bob title',
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/${post.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(403);
		expectErrorEnvelope(response.body);

		const publicRead = await request(app).get(`/api/posts/${post.id}`);

		expect(publicRead.status).toBe(200);
	});

	it("returns the same 404 for another author's draft as for a missing post and keeps it", async () => {
		const draft = await createPost({
			authorId: bobUser.id,
			content: 'Bob draft content',
			published: false,
			title: 'Bob draft',
		});
		const token = await loginToken(alice);

		const draftResponse = await request(app)
			.delete(`/api/posts/${draft.id}`)
			.set('Authorization', `Bearer ${token}`);
		const missingResponse = await request(app)
			.delete('/api/posts/999999')
			.set('Authorization', `Bearer ${token}`);

		expect(draftResponse.status).toBe(404);
		expect(draftResponse.body).toEqual(missingResponse.body);

		const bobToken = await loginToken(bob);
		const mine = await request(app)
			.get('/api/posts/mine')
			.set('Authorization', `Bearer ${bobToken}`);

		expect(mine.body).toHaveLength(1);
	});

	it.each(malformedPostIds)(
		'rejects the malformed identifier %s with 400',
		async (postId) => {
			const response = await request(app)
				.delete(`/api/posts/${postId}`)
				.set('Authorization', `Bearer ${await loginToken(alice)}`);

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);
});
