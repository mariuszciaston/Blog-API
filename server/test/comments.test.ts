import jwt from 'jsonwebtoken';
import request from 'supertest';
import { expect, test } from 'vitest';

import { app } from '../src/app.js';
import { discussion } from './post-helpers.js';

test('guests read anonymous and named comments oldest first with original text', async () => {
	const { path } = await discussion();
	await request(app).get(path).expect(200, { data: [] });
	const comments = [];
	for (const input of [
		{ content: '  Hello\r\nworld  ' },
		{ authorName: '🌱'.repeat(50), content: '🌱'.repeat(2000) },
	]) {
		const response = await request(app).post(path).send(input).expect(201);
		const { data } = response.body as {
			data: { createdAt: string; id: number };
		};
		expect(data.id).toBeGreaterThan(0);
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

test('supplied credentials never create a guest comment', async () => {
	const { path, token } = await discussion();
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
	await submit('Bearer ' + token).expect(403);
	await request(app).get(path).expect(200, { data: [] });
});
