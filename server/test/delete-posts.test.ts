import request from 'supertest';
import { expect, test } from 'vitest';

import { app } from '../src/app.js';
import { discussion, save, signIn } from './post-helpers.js';

test.each(['published', 'unpublished'])(
	'the owner permanently deletes a %s post and its discussion',
	async (state) => {
		const { id, path, publish, token } = await discussion();
		const post = '/api/posts/' + id;
		await request(app).post(path).send({ content: 'Removed' }).expect(201);
		if (state === 'unpublished') await publish(false, 2);

		const other = await save(token);
		const otherPath = '/api/posts/' + other.id;
		await request(app)
			.patch(otherPath + '/publish')
			.auth(token, { type: 'bearer' })
			.send({ published: true, version: 1 })
			.expect(200);
		const kept = await request(app)
			.post(otherPath + '/comments')
			.send({ content: 'Keep me' })
			.expect(201);

		await request(app)
			.delete(post)
			.auth(token, { type: 'bearer' })
			.expect(204, '');
		await request(app).delete(post).auth(token, { type: 'bearer' }).expect(404);
		for (const suffix of ['', '/comments']) {
			await request(app)
				.get(post + suffix)
				.expect(404);
			await request(app)
				.get('/api/me/posts/' + id + suffix)
				.auth(token, { type: 'bearer' })
				.expect(404);
		}
		const feed = await request(app).get('/api/posts').expect(200);
		const dashboard = await request(app)
			.get('/api/me/posts')
			.auth(token, { type: 'bearer' })
			.expect(200);
		for (const list of [feed, dashboard]) {
			expect(list.body).toEqual({
				data: [expect.objectContaining({ commentCount: 1, id: other.id })],
			});
		}
		await request(app)
			.get(otherPath + '/comments')
			.expect(200, {
				data: [(kept.body as { data: unknown }).data],
			});
	},
);

test('denied deletion preserves the discussion and hides drafts from other authors', async () => {
	const { id, path, publish, token } = await discussion();
	const other = await signIn('other@example.test');
	const post = '/api/posts/' + id;
	const comment = await request(app)
		.post(path)
		.auth(other.token, { type: 'bearer' })
		.send({ content: 'Keep my comment' })
		.expect(201);
	const discussionBody = { data: [(comment.body as { data: unknown }).data] };

	await request(app).delete(post).expect(401);
	await request(app)
		.delete(post)
		.auth(other.token, { type: 'bearer' })
		.expect(403);
	await request(app).get(path).expect(200, discussionBody);

	await publish(false, 2);
	await request(app)
		.delete(post)
		.auth(other.token, { type: 'bearer' })
		.expect(404);
	await request(app)
		.get('/api/me/posts/' + id + '/comments')
		.auth(token, { type: 'bearer' })
		.expect(200, discussionBody);
});

test('a new comment after confirmation prevents permanent deletion', async () => {
	const { id, path, token } = await discussion();
	const post = '/api/posts/' + id;
	const comment = await request(app)
		.post(path)
		.send({ content: 'New arrival' })
		.expect(201);
	const remove = (count: string) =>
		request(app)
			.delete(post)
			.auth(token, { type: 'bearer' })
			.set('Expected-Comment-Count', count);

	await remove('0').expect(409);
	await request(app)
		.get(path)
		.expect(200, { data: [(comment.body as { data: unknown }).data] });
	await remove('1').expect(204);
});
