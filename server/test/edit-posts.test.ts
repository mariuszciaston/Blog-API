import request from 'supertest';
import { expect, test } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { draft, expectValidationError, save, signIn } from './post-helpers.js';

function editPost(id: number, token: string) {
	return request(app)
		.put('/api/posts/' + id)
		.auth(token, { type: 'bearer' });
}

test('only one competing edit wins and the stale save leaves it intact', async () => {
	const { token } = await signIn();
	const post = await save(token);
	const edits = [
		{ content: 'First\nrevision', title: 'First tab' },
		{ content: 'Second revision', title: 'Second tab' },
	];
	const results = await Promise.all(
		edits.map((edit) => editPost(post.id, token).send({ ...edit, version: 1 })),
	);
	expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
	const winner = results.findIndex((result) => result.status === 200);
	expect(results[winner].body).toMatchObject({
		data: {
			...edits[winner],
			id: post.id,
			published: false,
			publishedAt: null,
			version: 2,
		},
	});
	await request(app)
		.get('/api/me/posts/' + post.id)
		.auth(token, { type: 'bearer' })
		.expect(200, results[winner].body);
});

test('invalid edits leave the original draft and version intact', async () => {
	const { token } = await signIn();
	const post = await save(token);
	const edit = { content: 'New text', title: 'Revision', version: 1 };
	for (const fields of [
		{ version: undefined },
		{ version: '1' },
		{ version: [1] },
		{ version: 0 },
		{ version: 1.5 },
		{ version: 2147483648 },
		{ title: undefined },
		{ title: ' ' },
		{ title: 'a'.repeat(201) },
		{ content: undefined },
		{ content: '\n' },
		{ content: 'a'.repeat(100001) },
		{ published: true },
		{ authorId: 2 },
	]) {
		await editPost(post.id, token)
			.send({ ...edit, ...fields })
			.expect(400)
			.expect(expectValidationError);
	}
	await request(app)
		.put('/api/posts/' + post.id + 'x')
		.auth(token, { type: 'bearer' })
		.send(edit)
		.expect(400);
	await request(app)
		.get('/api/me/posts/' + post.id)
		.auth(token, { type: 'bearer' })
		.expect(200, { data: post });
});

test('other authors can only distinguish published posts from hidden or missing posts', async () => {
	const owner = await signIn();
	const other = await signIn('other@example.test');
	const hidden = await save(owner.token);
	const visible = await prisma.post.create({
		data: {
			...draft,
			authorId: owner.id,
			published: true,
			publishedAt: new Date(),
		},
	});
	const edit = { ...draft, title: 'Unauthorized', version: 1 };
	await request(app)
		.put('/api/posts/' + visible.id)
		.send(edit)
		.expect(401);
	for (const [id, status] of [
		[hidden.id, 404],
		[2147483647, 404],
		[visible.id, 403],
	]) {
		await editPost(id, other.token).send(edit).expect(status);
	}
	for (const post of [hidden, visible]) {
		const response = await request(app)
			.get('/api/me/posts/' + post.id)
			.auth(owner.token, { type: 'bearer' })
			.expect(200);
		expect(response.body).toMatchObject({
			data: { ...draft, authorId: owner.id, version: 1 },
		});
	}
});

test('a maximum escaped edit moves a published post first without changing publication', async () => {
	const { id, token } = await signIn();
	const publishedAt = new Date('2024-01-01T00:00:00Z');
	const published = await prisma.post.create({
		data: {
			...draft,
			authorId: id,
			published: true,
			publishedAt,
			updatedAt: publishedAt,
			version: 3,
		},
	});
	const newer = await prisma.post.create({
		data: {
			...draft,
			authorId: id,
			updatedAt: new Date('2025-01-01T00:00:00Z'),
		},
	});
	const title = '🌱'.repeat(200);
	const content = '🌱'.repeat(100_000);
	const response = await editPost(published.id, token)
		.type('json')
		.send(
			JSON.stringify({ content, title, version: 3 }).replaceAll(
				'🌱',
				'\\ud83c\\udf31',
			),
		)
		.expect(200);
	expect(response.body).toMatchObject({
		data: {
			authorId: id,
			content,
			published: true,
			publishedAt: publishedAt.toISOString(),
			title,
			version: 4,
		},
	});
	const { updatedAt } = (response.body as { data: { updatedAt: string } }).data;
	expect(Date.parse(updatedAt)).toBeGreaterThan(newer.updatedAt.getTime());
	const list = await request(app)
		.get('/api/me/posts')
		.auth(token, { type: 'bearer' })
		.expect(200);
	expect(list.body).toMatchObject({
		data: [
			{ id: published.id, title, updatedAt, version: 4 },
			{ id: newer.id },
		],
	});
});

test('an exhausted version cannot overflow on save', async () => {
	const { id, token } = await signIn();
	const version = 2147483647;
	const post = await prisma.post.create({
		data: { ...draft, authorId: id, version },
	});
	await editPost(post.id, token)
		.send({ ...draft, version })
		.expect(409);
});
