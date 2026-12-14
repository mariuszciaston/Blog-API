import bcrypt from 'bcryptjs';
import request from 'supertest';
import { expect } from 'vitest';

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

export interface CommentResponse {
	author: null | { id: number; name: string };
	authorName: null | string;
	content: string;
	createdAt: string;
	id: number;
}

export interface PostResponse {
	author: { id: number; name: string };
	content: string;
	createdAt: string;
	id: number;
	published: boolean;
	title: string;
	updatedAt: string;
}

export interface TestComment {
	authorId?: number;
	authorName?: string;
	content: string;
	createdAt?: Date;
	postId: number;
}

export interface TestPost {
	authorId: number;
	content: string;
	createdAt?: Date;
	published?: boolean;
	title: string;
	updatedAt?: Date;
}

export const malformedPostIds = ['abc', '0', '01', '-1', '1.5', '2147483648'];

export interface TestUser {
	email: string;
	name: string;
	password: string;
}

export const alice = {
	email: 'alice@example.com',
	name: 'Alice',
	password: 'alice-password',
} satisfies TestUser;

export const bob = {
	email: 'bob@example.com',
	name: 'Bob',
	password: 'bob-password',
} satisfies TestUser;

export async function createComment(input: TestComment) {
	return prisma.comment.create({
		data: {
			authorId: input.authorId ?? null,
			authorName: input.authorName ?? null,
			content: input.content,
			createdAt: input.createdAt,
			postId: input.postId,
		},
	});
}

export async function createPost(input: TestPost) {
	return prisma.post.create({
		data: {
			authorId: input.authorId,
			content: input.content,
			createdAt: input.createdAt,
			published: input.published ?? false,
			title: input.title,
			updatedAt: input.updatedAt,
		},
	});
}

export async function createUser(input: TestUser) {
	return prisma.user.create({
		data: {
			email: input.email,
			name: input.name,
			passwordHash: await bcrypt.hash(input.password, 4),
		},
	});
}

export function expectErrorEnvelope(body: unknown): void {
	const envelope = body as { error?: { message?: unknown } };

	expect(typeof envelope.error?.message).toBe('string');
}

export async function loginToken(user: TestUser): Promise<string> {
	const response = await request(app)
		.post('/api/auth/login')
		.send({ email: user.email, password: user.password });
	const body = response.body as { token?: unknown };

	if (response.status !== 200 || typeof body.token !== 'string') {
		throw new Error(`Expected a login token, received ${response.status}.`);
	}

	return body.token;
}

export async function resetDatabase(): Promise<void> {
	await prisma.$executeRaw`TRUNCATE TABLE "Post", "User" RESTART IDENTITY CASCADE`;
}
