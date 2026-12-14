import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import {
	alice,
	bob,
	CommentResponse,
	createPost,
	createUser,
	expectErrorEnvelope,
	loginToken,
	malformedPostIds,
	resetDatabase,
} from './helpers.js';

describe('POST /api/posts/:postId/comments', () => {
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

	it('stores an anonymous comment with an optional name, trimmed', async () => {
		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.send({ authorName: '  Carol  ', content: '  Nice post  ' });

		expect(response.status).toBe(201);
		const body = response.body as CommentResponse;

		expect(body).toMatchObject({
			author: null,
			authorName: 'Carol',
			content: 'Nice post',
		});
		expect(typeof body.id).toBe('number');
		expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt);

		const comment = await prisma.comment.findUniqueOrThrow({
			where: { id: body.id },
		});

		expect(comment.authorId).toBeNull();
		expect(comment.authorName).toBe('Carol');
		expect(comment.content).toBe('Nice post');
		expect(comment.postId).toBe(post.id);
	});

	it.each([
		['an omitted name', undefined],
		['a null name', null],
		['a blank name', '   '],
	])(
		'accepts a nameless anonymous comment with %s',
		async (_label, authorName) => {
			const body: Record<string, unknown> = { content: 'Nameless comment' };

			if (authorName !== undefined) {
				body.authorName = authorName;
			}

			const response = await request(app)
				.post(`/api/posts/${post.id}/comments`)
				.send(body);

			expect(response.status).toBe(201);
			expect(response.body).toMatchObject({
				author: null,
				authorName: null,
				content: 'Nameless comment',
			});
		},
	);

	it('attributes the comment to the account and ignores a submitted name', async () => {
		const token = await loginToken(bob);

		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.set('Authorization', `Bearer ${token}`)
			.send({ authorName: 'Spoofed', content: 'Registered comment' });

		expect(response.status).toBe(201);
		const body = response.body as CommentResponse;

		expect(body).toMatchObject({
			author: { id: bobUser.id, name: bob.name },
			authorName: null,
			content: 'Registered comment',
		});
		expect(JSON.stringify(body)).not.toContain(bob.email);
		expect(body).not.toHaveProperty('passwordHash');

		const comment = await prisma.comment.findUniqueOrThrow({
			where: { id: body.id },
		});

		expect(comment.authorId).toBe(bobUser.id);
		expect(comment.authorName).toBeNull();
	});

	it.each([201, 'n'.repeat(201)])(
		'ignores an invalid submitted name when authenticated (%s)',
		async (invalidName) => {
			const token = await loginToken(bob);

			const response = await request(app)
				.post(`/api/posts/${post.id}/comments`)
				.set('Authorization', `Bearer ${token}`)
				.send({
					authorName: invalidName,
					content: 'Registered comment',
				});

			expect(response.status).toBe(201);
			expect(response.body).toMatchObject({
				author: { id: bobUser.id, name: bob.name },
				authorName: null,
				content: 'Registered comment',
			});
		},
	);

	it('returns the created comment in the public list unchanged', async () => {
		const created = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.send({ authorName: 'Carol', content: 'Listed comment' });

		expect(created.status).toBe(201);

		const listed = await request(app).get(`/api/posts/${post.id}/comments`);

		expect(listed.status).toBe(200);
		expect(listed.body).toEqual([created.body]);
	});

	it('rejects a malformed token with 401 and creates nothing', async () => {
		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.set('Authorization', 'Bearer not-a-real-token')
			.send({ content: 'Anonymous comment' });

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
		expect(await prisma.comment.count()).toBe(0);
	});

	it('rejects an expired token with 401 and creates nothing', async () => {
		const token = jwt.sign({}, env.jwtSecret, {
			expiresIn: '-1s',
			subject: String(bobUser.id),
		});

		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.set('Authorization', `Bearer ${token}`)
			.send({ content: 'Anonymous comment' });

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
		expect(await prisma.comment.count()).toBe(0);
	});

	it.each(['Bearer', 'Basic abc', 'Bearer a b'])(
		'rejects the present but malformed authorization header %s with 401',
		async (header) => {
			const response = await request(app)
				.post(`/api/posts/${post.id}/comments`)
				.set('Authorization', header)
				.send({ content: 'Anonymous comment' });

			expect(response.status).toBe(401);
			expectErrorEnvelope(response.body);
			expect(await prisma.comment.count()).toBe(0);
		},
	);

	it('rejects a token whose user no longer exists with 401', async () => {
		const token = await loginToken(bob);

		await prisma.user.delete({ where: { id: bobUser.id } });

		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.set('Authorization', `Bearer ${token}`)
			.send({ content: 'Anonymous comment' });

		expect(response.status).toBe(401);
		expect(await prisma.comment.count()).toBe(0);
	});

	it('rejects an invalid token before checking the post, returning 401', async () => {
		const response = await request(app)
			.post('/api/posts/999999/comments')
			.set('Authorization', 'Bearer not-a-real-token')
			.send({ content: 'Anonymous comment' });

		expect(response.status).toBe(401);
	});

	it('returns 404 for a draft, indistinguishable from a missing post', async () => {
		const draft = await createPost({
			authorId: aliceUser.id,
			content: 'Draft content',
			published: false,
			title: 'Draft post',
		});

		const draftResponse = await request(app)
			.post(`/api/posts/${draft.id}/comments`)
			.send({ content: 'Comment on a draft' });
		const missingResponse = await request(app)
			.post('/api/posts/999999/comments')
			.send({ content: 'Comment on a missing post' });

		expect(draftResponse.status).toBe(404);
		expect(missingResponse.status).toBe(404);
		expect(draftResponse.body).toEqual(missingResponse.body);
		expectErrorEnvelope(draftResponse.body);
		expect(await prisma.comment.count()).toBe(0);
	});

	it.each(malformedPostIds)(
		'rejects the malformed identifier %s with 400',
		async (postId) => {
			const response = await request(app)
				.post(`/api/posts/${postId}/comments`)
				.send({ content: 'Comment' });

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);

	const invalidBodies: [
		string,
		Record<string, unknown>,
		Record<string, string>,
	][] = [
		['a missing content', {}, { content: 'Content is required.' }],
		[
			'a non-string content',
			{ content: 42 },
			{ content: 'Content must be a string.' },
		],
		[
			'a blank content',
			{ content: '   ' },
			{ content: 'Content is required.' },
		],
		[
			'content over 1000 characters',
			{ content: 'c'.repeat(1_001) },
			{ content: 'Content must be at most 1000 characters.' },
		],
		[
			'a non-string author name',
			{ authorName: 42, content: 'Comment' },
			{ authorName: 'Author name must be a string.' },
		],
		[
			'an author name over 200 characters',
			{ authorName: 'n'.repeat(201), content: 'Comment' },
			{ authorName: 'Author name must be at most 200 characters.' },
		],
	];

	it.each(invalidBodies)(
		'rejects %s with field details and creates nothing',
		async (_label, body, fields) => {
			const response = await request(app)
				.post(`/api/posts/${post.id}/comments`)
				.send(body);

			expect(response.status).toBe(400);
			expect(response.body).toEqual({
				error: { fields, message: 'Validation failed.' },
			});
			expect(await prisma.comment.count()).toBe(0);
		},
	);

	it.each([
		['authorId', 42],
		['author', 'Bob'],
		['postId', 1],
		['published', true],
	])('rejects the %s field and creates nothing', async (field, value) => {
		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.send({ content: 'Comment', [field]: value });

		expect(response.status).toBe(400);
		expect(response.body).toEqual({
			error: {
				fields: { [field]: `${field} cannot be set by the client.` },
				message: 'Validation failed.',
			},
		});
		expect(await prisma.comment.count()).toBe(0);
	});

	it('rejects a non-object body', async () => {
		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.send([]);

		expect(response.status).toBe(400);
		expect(response.body).toEqual({
			error: {
				fields: { body: 'Request body must be a JSON object.' },
				message: 'Validation failed.',
			},
		});
	});

	it('accepts content and name at their length limits', async () => {
		const content = 'c'.repeat(1_000);
		const authorName = 'n'.repeat(200);

		const response = await request(app)
			.post(`/api/posts/${post.id}/comments`)
			.send({ authorName, content });

		expect(response.status).toBe(201);
		expect(response.body).toMatchObject({ authorName, content });
	});
});
