import bcrypt from 'bcryptjs';

import { prisma } from '../src/lib/prisma.js';

const devPassword = 'password123';

interface SeedAuthor {
	email: string;
	name: string;
	post: {
		content: string;
		title: string;
	};
}

const authors: SeedAuthor[] = [
	{
		email: 'alice@example.com',
		name: 'Alice',
		post: {
			content: 'This is my first post!',
			title: 'Hello World',
		},
	},
	{
		email: 'bob@example.com',
		name: 'Bob',
		post: {
			content: 'Bob writes here too.',
			title: 'Second Post',
		},
	},
];

async function main(): Promise<void> {
	const passwordHash = await bcrypt.hash(devPassword, 12);

	for (const author of authors) {
		await prisma.user.upsert({
			create: {
				email: author.email,
				name: author.name,
				passwordHash,
				posts: {
					create: author.post,
				},
			},
			update: {
				name: author.name,
				passwordHash,
			},
			where: { email: author.email },
		});
	}

	console.log(`Seeded ${authors.length} authors.`);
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
