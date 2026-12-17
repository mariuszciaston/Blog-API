import bcrypt from 'bcryptjs';

import { prisma } from '../src/lib/prisma.js';

async function seed() {
	await prisma.$transaction(async (tx) => {
		await tx.$executeRaw`LOCK TABLE "Author" IN SHARE ROW EXCLUSIVE MODE`;
		if (await tx.author.findFirst({ select: { id: true } })) return;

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

		await tx.author.create({
			data: {
				email,
				name: 'Mariusz',
				passwordHash: await bcrypt.hash(password, 12),
			},
		});
	});
}

try {
	await seed();
} catch {
	console.error('Failed to seed the first author.');
	process.exitCode = 1;
} finally {
	await prisma.$disconnect();
}
