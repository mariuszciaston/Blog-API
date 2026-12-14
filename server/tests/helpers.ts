import bcrypt from 'bcryptjs';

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

export async function createPost(input: TestPost) {
	return prisma.post.create({
		data: {
			authorId: input.authorId,
			content: input.content,
			published: input.published ?? false,
			title: input.title,
			...(input.createdAt ? { createdAt: input.createdAt } : {}),
			...(input.updatedAt ? { updatedAt: input.updatedAt } : {}),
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

export async function resetDatabase(): Promise<void> {
	await prisma.$executeRaw`TRUNCATE TABLE "Post", "User" RESTART IDENTITY CASCADE`;
}
