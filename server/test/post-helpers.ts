import request from 'supertest';
import { afterAll, afterEach, expect } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAuthor } from './auth-helpers.js';

const authors: number[] = [];
export const draft = {
	content: '  Opening\r\n\nSecond paragraph\n',
	title: 'First post',
};

export function expectValidationError({ body }: request.Response) {
	expect(body).toMatchObject({ error: { message: 'Validation failed' } });
}

export async function signIn(email = 'writer@example.test') {
	const password = 'password';
	const { id } = await createAuthor(email, password);
	authors.push(id);
	const response = await request(app)
		.post('/api/auth/login')
		.send({ email, password })
		.expect(200);
	const { token } = (response.body as { data: { token: string } }).data;
	return { id, token };
}

afterEach(async () => {
	await prisma.post.deleteMany({ where: { authorId: { in: authors } } });
	await prisma.author.deleteMany({ where: { id: { in: authors } } });
	authors.length = 0;
});

afterAll(async () => prisma.$disconnect());

export async function discussion() {
	const { id: authorId, token } = await signIn();
	const { id } = await save(token);
	const path = '/api/posts/' + id;
	const publish = (published: boolean, version: number) =>
		request(app)
			.patch(path + '/publish')
			.auth(token, { type: 'bearer' })
			.send({ published, version })
			.expect(200);
	await publish(true, 1);
	return { authorId, id, path: path + '/comments', publish, token };
}

export async function save(token: string, input = draft) {
	const response = await request(app)
		.post('/api/posts')
		.auth(token, { type: 'bearer' })
		.send(input)
		.expect(201);
	return (
		response.body as {
			data: { createdAt: string; id: number; updatedAt: string };
		}
	).data;
}
