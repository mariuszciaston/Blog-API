import bcrypt from 'bcryptjs';

import { prisma } from '../src/lib/prisma.js';

const devPassword = 'password123';

interface SeedAuthor {
	email: string;
	name: string;
	post: SeedPost;
}

interface SeedComment {
	authorEmail?: string;
	authorName?: string;
	content: string;
}

interface SeedPost {
	comments?: SeedComment[];
	content: string;
	published: boolean;
	title: string;
}

const authors: SeedAuthor[] = [
	{
		email: 'alice@example.com',
		name: 'Alice',
		post: {
			comments: [
				{
					authorEmail: 'bob@example.com',
					content: 'Great first post, Alice!',
				},
				{ authorName: 'Carol', content: 'Thanks for sharing this.' },
				{ content: 'Nice work.' },
			],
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
	const userIds = new Map<string, number>();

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

		userIds.set(user.email, user.id);
	}

	for (const author of authors) {
		const authorId = userIds.get(author.email);

		if (authorId === undefined) {
			throw new Error(`Missing seeded user for ${author.email}.`);
		}

		await upsertPost(authorId, author.post, userIds);
	}

	console.log(`Seeded ${authors.length} authors.`);
}

async function upsertComment(
	postId: number,
	comment: SeedComment,
	userIds: Map<string, number>,
): Promise<void> {
	const data = {
		authorId: comment.authorEmail
			? (userIds.get(comment.authorEmail) ?? null)
			: null,
		authorName: comment.authorName ?? null,
		content: comment.content,
	};
	const existing = await prisma.comment.findFirst({
		where: { content: comment.content, postId },
	});

	if (existing) {
		await prisma.comment.update({ data, where: { id: existing.id } });
		return;
	}

	await prisma.comment.create({ data: { ...data, postId } });
}

async function upsertPost(
	authorId: number,
	post: SeedPost,
	userIds: Map<string, number>,
): Promise<void> {
	const { comments = [], ...fields } = post;
	const existing = await prisma.post.findFirst({
		where: { authorId, title: post.title },
	});
	let postId: number;

	if (existing) {
		const updated = await prisma.post.update({
			data: fields,
			where: { id: existing.id },
		});

		postId = updated.id;
	} else {
		const created = await prisma.post.create({
			data: { ...fields, authorId },
		});

		postId = created.id;
	}

	for (const comment of comments) {
		await upsertComment(postId, comment, userIds);
	}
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
