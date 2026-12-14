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

describe('PATCH /api/posts/:postId/publish', () => {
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
			content: 'Draft content',
			title: 'Draft title',
		});

		const response = await request(app)
			.patch(`/api/posts/${post.id}/publish`)
			.send({ published: true });

		expect(response.status).toBe(401);
		expectErrorEnvelope(response.body);
	});

	it('publishes an own draft and returns the updated post', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Draft content',
			published: false,
			title: 'Draft title',
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.patch(`/api/posts/${post.id}/publish`)
			.set('Authorization', `Bearer ${token}`)
			.send({ published: true });

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			author: { id: aliceUser.id, name: alice.name },
			content: 'Draft content',
			id: post.id,
			published: true,
			title: 'Draft title',
		});

		const publicRead = await request(app).get(`/api/posts/${post.id}`);

		expect(publicRead.status).toBe(200);
	});

	it('unpublishes an own published post and returns the updated post', async () => {
		const post = await createPost({
			authorId: aliceUser.id,
			content: 'Published content',
			published: true,
			title: 'Published title',
		});
		const token = await loginToken(alice);

		const response = await request(app)
			.patch(`/api/posts/${post.id}/publish`)
			.set('Authorization', `Bearer ${token}`)
			.send({ published: false });

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			content: 'Published content',
			published: false,
			title: 'Published title',
		});

		const publicRead = await request(app).get(`/api/posts/${post.id}`);

		expect(publicRead.status).toBe(404);
	});

	it.each([true, false])(
		'is idempotent when setting published to %s repeatedly',
		async (published) => {
			const post = await createPost({
				authorId: aliceUser.id,
				content: 'Post content',
				published: !published,
				title: 'Post title',
			});
			const token = await loginToken(alice);

			const first = await request(app)
				.patch(`/api/posts/${post.id}/publish`)
				.set('Authorization', `Bearer ${token}`)
				.send({ published });
			const second = await request(app)
				.patch(`/api/posts/${post.id}/publish`)
				.set('Authorization', `Bearer ${token}`)
				.send({ published });

			expect(first.status).toBe(200);
			expect(second.status).toBe(200);
			expect((first.body as PostResponse).published).toBe(published);
			expect((second.body as PostResponse).published).toBe(published);
		},
	);

	it.each([
		[
			'a missing published field',
			{},
			{ published: 'Published must be a boolean.' },
		],
		[
			'a string published field',
			{ published: 'true' },
			{ published: 'Published must be a boolean.' },
		],
		[
			'a numeric published field',
			{ published: 1 },
			{ published: 'Published must be a boolean.' },
		],
		[
			'a null published field',
			{ published: null },
			{ published: 'Published must be a boolean.' },
		],
		['a non-object body', [], { body: 'Request body must be a JSON object.' }],
	])(
		'rejects %s with 400 and changes nothing',
		async (_label, body, fields) => {
			const post = await createPost({
				authorId: aliceUser.id,
				content: 'Draft content',
				published: false,
				title: 'Draft title',
			});
			const token = await loginToken(alice);

			const response = await request(app)
				.patch(`/api/posts/${post.id}/publish`)
				.set('Authorization', `Bearer ${token}`)
				.send(body);

			expect(response.status).toBe(400);
			expect(response.body).toEqual({
				error: { fields, message: 'Validation failed.' },
			});

			const mine = await request(app)
				.get('/api/posts/mine')
				.set('Authorization', `Bearer ${token}`);

			expect(mine.body).toEqual([
				expect.objectContaining({ published: false }),
			]);
		},
	);

	it('returns 404 for a missing post', async () => {
		const response = await request(app)
			.patch('/api/posts/999999/publish')
			.set('Authorization', `Bearer ${await loginToken(alice)}`)
			.send({ published: true });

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
			.patch(`/api/posts/${post.id}/publish`)
			.set('Authorization', `Bearer ${token}`)
			.send({ published: false });

		expect(response.status).toBe(403);
		expectErrorEnvelope(response.body);

		const publicRead = await request(app).get(`/api/posts/${post.id}`);

		expect(publicRead.status).toBe(200);
	});

	it("returns the same 404 for another author's draft as for a missing post and changes nothing", async () => {
		const draft = await createPost({
			authorId: bobUser.id,
			content: 'Bob draft content',
			published: false,
			title: 'Bob draft',
		});
		const token = await loginToken(alice);

		const draftResponse = await request(app)
			.patch(`/api/posts/${draft.id}/publish`)
			.set('Authorization', `Bearer ${token}`)
			.send({ published: true });
		const missingResponse = await request(app)
			.patch('/api/posts/999999/publish')
			.set('Authorization', `Bearer ${token}`)
			.send({ published: true });

		expect(draftResponse.status).toBe(404);
		expect(draftResponse.body).toEqual(missingResponse.body);

		const bobToken = await loginToken(bob);
		const mine = await request(app)
			.get('/api/posts/mine')
			.set('Authorization', `Bearer ${bobToken}`);

		expect(mine.body).toEqual([expect.objectContaining({ published: false })]);
	});

	it.each(malformedPostIds)(
		'rejects the malformed identifier %s with 400',
		async (postId) => {
			const response = await request(app)
				.patch(`/api/posts/${postId}/publish`)
				.set('Authorization', `Bearer ${await loginToken(alice)}`)
				.send({ published: true });

			expect(response.status).toBe(400);
			expectErrorEnvelope(response.body);
		},
	);
});
