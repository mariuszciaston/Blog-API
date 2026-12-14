import bcrypt from 'bcryptjs';

import { prisma } from '../src/lib/prisma.js';

const devPassword = 'password123';

interface SeedAuthor {
	email: string;
	name: string;
	post: {
		content: string;
		published: boolean;
		title: string;
	};
}

const authors: SeedAuthor[] = [
	{
		email: 'alice@example.com',
		name: 'Alice',
		post: {
			content: 'This is my first post!',
			published: true,
			title: 'Hello World',
		},
	},
	{
		email: 'bob@example.com',
		name: 'Bob',
		post: {
			content: 'Bob writes here too.',
			published: false,
			title: 'Second Post',
		},
	},
];

async function main(): Promise<void> {
	const passwordHash = await bcrypt.hash(devPassword, 12);

	for (const author of authors) {
		const user = await prisma.user.upsert({
			create: {
				email: author.email,
				name: author.name,
				passwordHash,
			},
			update: {
				name: author.name,
				passwordHash,
			},
			where: { email: author.email },
		});

		await upsertPost(user.id, author.post);
	}

	console.log(`Seeded ${authors.length} authors.`);
}

async function upsertPost(
	authorId: number,
	post: SeedAuthor['post'],
): Promise<void> {
	const existing = await prisma.post.findFirst({
		where: { authorId, title: post.title },
	});

	if (existing) {
		await prisma.post.update({
			data: post,
			where: { id: existing.id },
		});
		return;
	}

	await prisma.post.create({
		data: { ...post, authorId },
	});
}

main()
	.then(async () => {
		await prisma.$disconnect();
	})
	.catch(async (error: unknown) => {
		console.error(error);
		await prisma.$disconnect();
		process.exit(1);
	});
