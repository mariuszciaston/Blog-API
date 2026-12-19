import bcrypt from 'bcryptjs';

import { prisma } from '../src/lib/prisma.js';
import posts from './posts.json' with { type: 'json' };

async function seed() {
	await prisma.$transaction(async (tx) => {
		await tx.$executeRaw`LOCK TABLE "Author" IN SHARE ROW EXCLUSIVE MODE`;
		let author = await tx.author.findFirst({
			orderBy: { id: 'asc' },
			select: { id: true },
		});

		if (!author) {
			const email = process.env.SEED_AUTHOR_EMAIL?.trim().toLowerCase();
			const password = process.env.SEED_AUTHOR_PASSWORD;
			if (!email || !password) {
				console.error(
					'SEED_AUTHOR_EMAIL and SEED_AUTHOR_PASSWORD are required to create the first author.',
				);
				process.exitCode = 1;
				return;
			}

			if (bcrypt.truncates(password)) {
				console.error('SEED_AUTHOR_PASSWORD must be at most 72 UTF-8 bytes.');
				process.exitCode = 1;
				return;
			}

			author = await tx.author.create({
				data: {
					email,
					name: 'Mariusz',
					passwordHash: await bcrypt.hash(password, 12),
				},
				select: { id: true },
			});
		}

		const existing = await tx.post.findMany({
			select: { title: true },
			where: {
				authorId: author.id,
				title: { in: posts.map((post) => post.title) },
			},
		});
		const titles = new Set(existing.map((post) => post.title));
		const missing = posts.filter((post) => !titles.has(post.title));
		if (!missing.length) return;

		const publishedAt = new Date();
		await tx.post.createMany({
			// The feed breaks publication time ties by descending ID.
			data: missing.reverse().map((post) => ({
				...post,
				authorId: author.id,
				published: true,
				publishedAt,
			})),
		});
	});
}

try {
	await seed();
} catch {
	console.error('Failed to seed the first author and posts.');
	process.exitCode = 1;
} finally {
	await prisma.$disconnect();
}
