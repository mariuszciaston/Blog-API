import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import {
	alice,
	bob,
	CommentResponse,
	createComment,
	createPost,
	createUser,
	expectErrorEnvelope,
	malformedPostIds,
	resetDatabase,
} from './helpers.js';

describe('GET /api/posts/:postId/comments', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;
	let bobUser: Awaited<ReturnType<typeof createUser>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
		bobUser = await createUser(bob);
	});

	it('returns comments oldest first, distinguishing attribution', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Published content',
			published: true,
			title: 'Published post',
		});
		const registered = await createComment({
			authorId: bobUser.id,
			content: 'Registered comment',
			createdAt: new Date('2026-01-01T10:00:00.000Z'),
			postId: post.id,
		});
		const namedAnonymous = await createComment({
			authorName: 'Carol',
			content: 'Named anonymous comment',
			createdAt: new Date('2026-01-02T10:00:00.000Z'),
			postId: post.id,
		});
		const namelessAnonymous = await createComment({
			content: 'Nameless anonymous comment',
			createdAt: new Date('2026-01-03T10:00:00.000Z'),
			postId: post.id,
		});

		const response = await request(app).get(`/api/posts/${post.id}/comments`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual([
			{
				author: { id: bobUser.id, name: bob.name },
				authorName: null,
				content: 'Registered comment',
				createdAt: '2026-01-01T10:00:00.000Z',
				id: registered.id,
			},
			{
				author: null,
				authorName: 'Carol',
				content: 'Named anonymous comment',
				createdAt: '2026-01-02T10:00:00.000Z',
				id: namedAnonymous.id,
			},
			{
				author: null,
				authorName: null,
				content: 'Nameless anonymous comment',
				createdAt: '2026-01-03T10:00:00.000Z',
				id: namelessAnonymous.id,
			},
		] satisfies CommentResponse[]);
		expect(JSON.stringify(response.body)).not.toContain(bob.email);
		expect(JSON.stringify(response.body)).not.toContain('passwordHash');
	});

	it('returns an empty list for a published post without comments', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Published content',
			published: true,
			title: 'Published post',
		});

		const response = await request(app).get(`/api/posts/${post.id}/comments`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual([]);
	});

	it('returns the same 404 for a draft as for a missing post', async () => {
		const draft = await createPost({
			authorId: aliceUser.id,
			content: 'Draft content',
			published: false,
			title: 'Draft post',
		});
		await createComment({
			content: 'Comment on a draft',
			postId: draft.id,
		});

		const draftResponse = await request(app).get(
			`/api/posts/${draft.id}/comments`,
		);
		const missingResponse = await request(app).get(
			'/api/posts/999999/comments',
		);

		expect(draftResponse.status).toBe(404);
		expect(missingResponse.status).toBe(404);
		expect(draftResponse.body).toEqual(missingResponse.body);
		expectErrorEnvelope(draftResponse.body);
	});

	it.each(malformedPostIds)(
		'rejects the malformed identifier %s with 400',
		async (postId) => {
			const response = await request(app).get(`/api/posts/${postId}/comments`);

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);
});
