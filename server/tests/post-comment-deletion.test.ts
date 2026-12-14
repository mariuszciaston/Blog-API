import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import {
	alice,
	bob,
	createComment,
	createPost,
	createUser,
	expectErrorEnvelope,
	loginToken,
	malformedPostIds,
	resetDatabase,
} from './helpers.js';

describe('DELETE /api/posts/:postId/comments/:commentId', () => {
	let aliceUser: Awaited<ReturnType<typeof createUser>>;
	let bobUser: Awaited<ReturnType<typeof createUser>>;
	let post: Awaited<ReturnType<typeof createPost>>;

	beforeEach(async () => {
		await resetDatabase();
		aliceUser = await createUser(alice);
		bobUser = await createUser(bob);
		post = await createPost({
			authorId: aliceUser.id,
			content: 'Published content',
			published: true,
			title: 'Published post',
		});
	});

	it('lets the comment author delete their own comment and returns 204', async () => {
		const comment = await createComment({
			authorId: bobUser.id,
			content: 'Bob comment',
			postId: post.id,
		});
		const token = await loginToken(bob);

		const response = await request(app)
			.delete(`/api/posts/${post.id}/comments/${comment.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(204);
		expect(response.text).toBe('');
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).toBeNull();
	});

	it('lets the post author delete any comment on their post and returns 204', async () => {
		const comment = await createComment({
			authorId: bobUser.id,
			content: 'Bob comment',
			postId: post.id,
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/${post.id}/comments/${comment.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(204);
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).toBeNull();
	});

	it('lets the post author delete an anonymous comment', async () => {
		const comment = await createComment({
			authorName: 'Carol',
			content: 'Anonymous comment',
			postId: post.id,
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/${post.id}/comments/${comment.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(204);
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).toBeNull();
	});

	it('refuses an anonymous comment to anyone but the post author with 403', async () => {
		const comment = await createComment({
			content: 'Anonymous comment',
			postId: post.id,
		});
		const token = await loginToken(bob);

		const response = await request(app)
			.delete(`/api/posts/${post.id}/comments/${comment.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(403);
		expectErrorEnvelope(response.body);
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).not.toBeNull();
	});

	it('refuses a registered comment to a third user with 403 and keeps it', async () => {
		const carol = {
			email: 'carol@example.com',
			name: 'Carol',
			password: 'carol-password',
		};
		await createUser(carol);
		const comment = await createComment({
			authorId: bobUser.id,
			content: 'Bob comment',
			postId: post.id,
		});
		const token = await loginToken(carol);

		const response = await request(app)
			.delete(`/api/posts/${post.id}/comments/${comment.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(403);
		expectErrorEnvelope(response.body);
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).not.toBeNull();
	});

	it('requires authentication', async () => {
		const comment = await createComment({
			authorId: bobUser.id,
			content: 'Bob comment',
			postId: post.id,
		});

		const response = await request(app).delete(
			`/api/posts/${post.id}/comments/${comment.id}`,
		);

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).not.toBeNull();
	});

	it('returns 404 when the comment belongs to a different post', async () => {
		const requestPost = await createPost({
			authorId: bobUser.id,
			content: 'Request content',
			published: true,
			title: 'Request post',
		});
		const otherPost = await createPost({
			authorId: bobUser.id,
			content: 'Other content',
			published: true,
			title: 'Other post',
		});
		// Alice authors the comment, so only the post scoping stops her deleting
		// it through the wrong post.
		const comment = await createComment({
			authorId: aliceUser.id,
			content: 'Alice comment on the other post',
			postId: otherPost.id,
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/${requestPost.id}/comments/${comment.id}`)
			.set('Authorization', `Bearer ${token}`);
		const missingResponse = await request(app)
			.delete(`/api/posts/${requestPost.id}/comments/999999`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(404);
		expect(response.body).toEqual(missingResponse.body);
		expectErrorEnvelope(response.body);
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).not.toBeNull();
	});

	it('returns 404 for a missing comment', async () => {
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/${post.id}/comments/999999`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(404);
		expectErrorEnvelope(response.body);
	});

	it('returns 404 for a missing post', async () => {
		const comment = await createComment({
			authorId: bobUser.id,
			content: 'Bob comment',
			postId: post.id,
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/999999/comments/${comment.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(404);
		expectErrorEnvelope(response.body);
		expect(
			await prisma.comment.findUnique({ where: { id: comment.id } }),
		).not.toBeNull();
	});

	it.each(malformedPostIds)(
		'rejects the malformed post identifier %s with 400',
		async (postId) => {
			const response = await request(app)
				.delete(`/api/posts/${postId}/comments/1`)
				.set('Authorization', `Bearer ${await loginToken(alice)}`);

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);

	it.each(malformedPostIds)(
		'rejects the malformed comment identifier %s with 400',
		async (commentId) => {
			const response = await request(app)
				.delete(`/api/posts/${post.id}/comments/${commentId}`)
				.set('Authorization', `Bearer ${await loginToken(alice)}`);

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);

	it('removes every comment when the post is deleted', async () => {
		await createComment({
			authorId: bobUser.id,
			content: 'First comment',
			postId: post.id,
		});
		await createComment({
			authorName: 'Carol',
			content: 'Second comment',
			postId: post.id,
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.delete(`/api/posts/${post.id}`)
			.set('Authorization', `Bearer ${token}`);

		expect(response.status).toBe(204);
		expect(
			await prisma.comment.findMany({ where: { postId: post.id } }),
		).toEqual([]);
		expect(await prisma.comment.count()).toBe(0);
	});
});
