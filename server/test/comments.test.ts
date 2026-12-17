import type { Response } from 'supertest';

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { expect, test } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { discussion, signIn } from './post-helpers.js';

function readComment(response: Response) {
	const { data } = response.body as {
		data: { createdAt: string; id: number };
	};
	expect(Number.isInteger(data.id)).toBe(true);
	expect(data.id).toBeGreaterThan(0);
	return data;
}

test('guests read anonymous and named comments oldest first with original text', async () => {
	const { path } = await discussion();
	await request(app).get(path).expect(200, { data: [] });
	const comments = [];
	for (const input of [
		{ content: '  Hello\r\nworld  ' },
		{ authorName: '🌱'.repeat(50), content: '🌱'.repeat(2000) },
	]) {
		const response = await request(app).post(path).send(input).expect(201);
		const data = readComment(response);
		expect(data).toEqual({
			authorName: input.authorName ?? 'Anonymous',
			content: input.content,
			createdAt: new Date(data.createdAt).toISOString(),
			id: data.id,
		});
		comments.push(data);
	}
	await request(app).get(path).expect(200, { data: comments });
});

test('only plain text and an optional guest name are accepted', async () => {
	const { path } = await discussion();
	for (const input of [
		{},
		{ content: '   \n' },
		{ content: 3 },
		{ content: 'a\0b' },
		{ content: '🌱'.repeat(2001) },
		...[
			{ authorName: 'a'.repeat(51) },
			{ authorName: ' ' },
			{ authorName: null },
			{ email: 'guest@example.test' },
			{ authorId: 1 },
			{ isPostAuthor: true },
			{ extra: true },
		].map((fields) => ({ content: 'hello', ...fields })),
	]) {
		await request(app).post(path).send(input).expect(400);
	}
	for (const method of ['get', 'post'] as const) {
		await request(app)[method]('/api/posts/2147483648/comments').expect(400);
	}
	await request(app).get(path).expect(200, { data: [] });
});

test('unpublishing closes the discussion and preserves its comments and owner count', async () => {
	const { id, path, publish, token } = await discussion();
	const ownerList = () =>
		request(app).get('/api/me/posts').auth(token, { type: 'bearer' });
	const input = { content: 'Hello' };
	const response = await request(app).post(path).send(input).expect(201);
	await publish(false, 2);
	for (const url of [path, '/api/posts/2147483647/comments']) {
		await request(app).get(url).expect(404);
		await request(app).post(url).send(input).expect(404);
		await request(app)
			.post(url)
			.auth(token, { type: 'bearer' })
			.send(input)
			.expect(404);
	}
	expect((await ownerList().expect(200)).body).toMatchObject({
		data: [{ commentCount: 1, id }],
	});
	await publish(true, 3);
	await request(app)
		.get(path)
		.expect(200, { data: [(response.body as { data: unknown }).data] });
	await request(app).post(path).send(input).expect(201);
	for (const list of [ownerList(), request(app).get('/api/posts')]) {
		expect((await list.expect(200)).body).toMatchObject({
			data: [{ commentCount: 2, id }],
		});
	}
});

test('only signed-in commenters get badges even when all names match', async () => {
	const { path, token } = await discussion();
	const other = await signIn('other@example.test');
	const comments = [];
	for (const [credential, badge] of [
		[token, 'Post author'],
		[other.token, 'Author'],
		[undefined, undefined],
	] as const) {
		const submit = request(app).post(path);
		if (credential) submit.auth(credential, { type: 'bearer' });
		const response = await submit
			.send({ authorName: credential ? undefined : 'Author', content: 'Hi' })
			.expect(201);
		const data = readComment(response);
		expect(data).toStrictEqual({
			authorName: 'Author',
			...(badge && { badge }),
			content: 'Hi',
			createdAt: new Date(data.createdAt).toISOString(),
			id: data.id,
		});
		comments.push(data);
	}
	await request(app).get(path).expect(200, { data: comments });
});

test('renaming the post author updates existing bylines and signed-in comments', async () => {
	const { authorId, id, path, token } = await discussion();
	await request(app)
		.post(path)
		.auth(token, { type: 'bearer' })
		.send({ content: 'Hi' })
		.expect(201);
	await request(app)
		.post(path)
		.send({ authorName: 'Author', content: 'Hi' })
		.expect(201);
	await prisma.author.update({
		data: { name: 'Updated' },
		where: { id: authorId },
	});
	expect((await request(app).get(path).expect(200)).body).toMatchObject({
		data: [
			{ authorName: 'Updated', badge: 'Post author' },
			{ authorName: 'Author' },
		],
	});
	const feed = await request(app).get('/api/posts').expect(200);
	const article = await request(app)
		.get('/api/posts/' + id)
		.expect(200);
	const byline = { authorName: 'Updated', id };
	expect(feed.body).toMatchObject({ data: [byline] });
	expect(article.body).toMatchObject({ data: byline });
});

test('signed-in commenters cannot override their identity', async () => {
	const { path, token } = await discussion();
	for (const identity of [
		{ authorName: 'Fake' },
		{ authorId: 1 },
		{ badge: 'Author' },
	]) {
		await request(app)
			.post(path)
			.auth(token, { type: 'bearer' })
			.send({ content: 'Hi', ...identity })
			.expect(400);
	}
	await request(app).get(path).expect(200, { data: [] });
});

test('invalid credentials never create a guest comment', async () => {
	const { authorId, path, token } = await discussion();
	const expired = jwt.sign(
		{ ...jwt.decode(token, { json: true }), exp: 1 },
		process.env.JWT_SECRET!,
	);
	const submit = (authorization: string) =>
		request(app)
			.post(path)
			.set('Authorization', authorization)
			.send({ content: 'hello' });
	for (const header of [
		'',
		'Basic abc',
		'Bearer invalid',
		'Bearer ' + expired,
	]) {
		await submit(header).expect(401);
	}
	await prisma.author.update({
		data: { tokenVersion: { increment: 1 } },
		where: { id: authorId },
	});
	await submit('Bearer ' + token).expect(401);
	await request(app).get(path).expect(200, { data: [] });
});
