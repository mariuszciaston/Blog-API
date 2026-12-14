import bcrypt from 'bcryptjs';
import { expect } from 'vitest';

import { prisma } from '../src/lib/prisma.js';

export interface TestPost {
	authorId: number;
	content: string;
	createdAt?: Date;
	published?: boolean;
	title: string;
	updatedAt?: Date;
}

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

export async function resetDatabase(): Promise<void> {
	await prisma.$executeRaw`TRUNCATE TABLE "Post", "User" RESTART IDENTITY CASCADE`;
}
