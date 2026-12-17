import type { Response } from 'supertest';

import request from 'supertest';
import { expect, test } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { draft, save, signIn } from './post-helpers.js';

function publication(id: number, token: string) {
	return request(app)
		.patch('/api/posts/' + id + '/publish')
		.auth(token, { type: 'bearer' });
}

function publicationDate(response: Response) {
	const { publishedAt } = (response.body as { data: { publishedAt: string } })
		.data;
	expect(new Date(publishedAt).toISOString()).toBe(publishedAt);
	return publishedAt;
}

test('publication changes advance the version and preserve the first publication date', async () => {
	const { token } = await signIn();
	const post = await save(token);
	const set = (published: boolean, version: number) =>
		publication(post.id, token).send({ published, version });

	await set(false, 1).expect(200, { data: post });
	const first = await set(true, 1).expect(200);
	const publishedAt = publicationDate(first);
	expect(first.body).toMatchObject({ data: { published: true, version: 2 } });
	await set(true, 1).expect(409);
	await set(true, 2).expect(200, first.body);
	const hidden = await set(false, 2).expect(200);
	expect(hidden.body).toMatchObject({
		data: { published: false, publishedAt, version: 3 },
	});
	const restored = await set(true, 3).expect(200);
	expect(restored.body).toMatchObject({
		data: { published: true, publishedAt, version: 4 },
	});
});

test('public detail shows the full current article only while published, even for its owner', async () => {
	const { token } = await signIn();
	const { id } = await save(token);
	const path = '/api/posts/' + id;
	const privateRead = () =>
		request(app).get(path).auth(token, { type: 'bearer' });
	await privateRead().expect(404);
	const first = await publication(id, token)
		.send({ published: true, version: 1 })
		.expect(200);
	const publishedAt = publicationDate(first);
	const edited = {
		content: '🌱'.repeat(250) + draft.content,
		title: 'Updated',
	};
	await request(app)
		.put(path)
		.auth(token, { type: 'bearer' })
		.send({ ...edited, version: 2 })
		.expect(200);
	await request(app)
		.get(path)
		.expect(200, {
			data: { ...edited, authorName: 'Author', id, publishedAt },
		});
	await publication(id, token)
		.send({ published: false, version: 3 })
		.expect(200);
	await privateRead().expect(404);
	await request(app).get(path).expect(404);
});

test('the feed uses current bylines and excerpts and keeps first publication order', async () => {
	const { id, token } = await signIn();
	const later = await save(token);
	const excerpt = '🌱'.repeat(250);
	const earlier = await save(token, {
		content: excerpt + 'extra',
		title: 'Earlier',
	});
	const feed = () =>
		request(app).get('/api/posts').auth(token, { type: 'bearer' });
	await feed().expect(200, { data: [] });
	const publish = async (postId: number) => {
		const response = await publication(postId, token)
			.send({ published: true, version: 1 })
			.expect(200);
		return publicationDate(response);
	};
	const firstDate = await publish(earlier.id);
	const secondDate = await publish(later.id);
	await publication(earlier.id, token)
		.send({ published: false, version: 2 })
		.expect(200);
	await prisma.author.update({ data: { name: 'Renamed' }, where: { id } });
	const newest = {
		authorName: 'Renamed',
		commentCount: 0,
		excerpt: draft.content,
		id: later.id,
		publishedAt: secondDate,
		title: draft.title,
	};
	await feed().expect(200, { data: [newest] });
	await publication(earlier.id, token)
		.send({ published: true, version: 3 })
		.expect(200);
	await request(app)
		.get('/api/posts')
		.expect(200, {
			data: [
				newest,
				{
					authorName: 'Renamed',
					commentCount: 0,
					excerpt,
					id: earlier.id,
					publishedAt: firstDate,
					title: 'Earlier',
				},
			],
		});
});

test('publication requires an explicit Boolean and a numeric version from the owner', async () => {
	const owner = await signIn();
	const other = await signIn('other@example.test');
	const { id } = await save(owner.token);
	const publish = { published: true, version: 1 };
	await request(app)
		.patch('/api/posts/' + id + '/publish')
		.send(publish)
		.expect(401);
	await publication(id, other.token).send(publish).expect(404);
	await publication(2147483647, owner.token).send(publish).expect(404);
	for (const fields of [
		{ published: undefined },
		{ published: 'true' },
		{ published: 1 },
		{ published: [true] },
		{ version: undefined },
		{ version: '1' },
		{ version: 0 },
		{ publishedAt: null },
	]) {
		await publication(id, owner.token)
			.send({ ...publish, ...fields })
			.expect(400);
	}
	const visible = await publication(id, owner.token).send(publish).expect(200);
	await publication(id, other.token)
		.send({ published: false, version: 2 })
		.expect(403);
	await request(app)
		.get('/api/me/posts/' + id)
		.auth(owner.token, { type: 'bearer' })
		.expect(200, visible.body);
});

test('a concurrent edit and publication cannot both succeed at the same version', async () => {
	const { token } = await signIn();
	const { id } = await save(token);
	const results = await Promise.all([
		publication(id, token).send({ published: true, version: 1 }),
		request(app)
			.put('/api/posts/' + id)
			.auth(token, { type: 'bearer' })
			.send({ ...draft, title: 'Edited', version: 1 }),
	]);
	expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
	const winner = results.findIndex((result) => result.status === 200);
	await request(app)
		.get('/api/me/posts/' + id)
		.auth(token, { type: 'bearer' })
		.expect(200, results[winner].body);
});
