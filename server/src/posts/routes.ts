import { Router } from 'express';
import { body, param } from 'express-validator';

import { requireAuthor } from '../auth/routes.js';
import { ApiError } from '../lib/api-error.js';
import { prisma } from '../lib/prisma.js';
import { validate } from '../lib/validate.js';

export const posts = Router();

function textField(field: string, max: number) {
	return body(field)
		.isString()
		.bail()
		.matches(/\S/)
		.not()
		.contains('\0')
		.custom((value: string) => Array.from(value).length <= max);
}

const maxInt = 2147483647;
const postId = param('postId')
	.matches(/^[1-9]\d*$/)
	.isInt({ max: maxInt });
const postFields = [textField('title', 200), textField('content', 100_000)];

posts.post(
	'/posts',
	...postFields,
	validate('title', 'content'),
	async (req, res) => {
		const author = await requireAuthor(req);
		const { content, title } = req.body as { content: string; title: string };
		const post = await prisma.post.create({
			data: { authorId: author.id, content, title },
		});
		res.status(201).json({ data: post });
	},
);

posts.get('/me/posts/:postId', postId, validate(), async (req, res) => {
	const author = await requireAuthor(req);
	const post = await prisma.post.findUnique({
		where: { authorId: author.id, id: Number(req.params.postId) },
	});
	if (!post) throw new ApiError(404, 'Not found');
	res.json({ data: post });
});

posts.get('/me/posts', validate(), async (req, res) => {
	const author = await requireAuthor(req);
	const list = await prisma.post.findMany({
		orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
		select: {
			id: true,
			published: true,
			title: true,
			updatedAt: true,
			version: true,
		},
		where: { authorId: author.id },
	});
	// No comments can exist until the comment model is introduced.
	res.json({ data: list.map((post) => ({ ...post, commentCount: 0 })) });
});

const versionField = body('version')
	.custom((value: unknown) => Number.isInteger(value))
	.isInt({ max: maxInt, min: 1 });

posts.put(
	'/posts/:postId',
	postId,
	...postFields,
	versionField,
	validate('title', 'content', 'version'),
	async (req, res) => {
		const author = await requireAuthor(req);
		const id = Number(req.params.postId);
		const { content, title, version } = req.body as {
			content: string;
			title: string;
			version: number;
		};
		const post = await updatePost(id, author.id, version, { content, title });
		res.json({ data: post });
	},
);

async function rejectUpdate(id: number, authorId: number): Promise<never> {
	const current = await prisma.post.findUnique({
		select: { authorId: true, published: true },
		where: { id },
	});
	if (current?.authorId === authorId)
		throw new ApiError(409, 'Post version conflict');
	if (current?.published) throw new ApiError(403, 'Forbidden');
	throw new ApiError(404, 'Not found');
}

async function updatePost(
	id: number,
	authorId: number,
	version: number,
	changes:
		| { content: string; title: string }
		| { published: boolean; publishedAt?: Date },
) {
	const [post] = await prisma.post.updateManyAndReturn({
		data: { ...changes, version: { increment: 1 } },
		where: { authorId, id, version: { equals: version, lt: maxInt } },
	});
	return post ?? rejectUpdate(id, authorId);
}

posts.patch(
	'/posts/:postId/publish',
	postId,
	versionField,
	body('published').isBoolean({ strict: true }),
	validate('published', 'version'),
	async (req, res) => {
		const author = await requireAuthor(req);
		const id = Number(req.params.postId);
		const { published, version } = req.body as {
			published: boolean;
			version: number;
		};
		const current = await prisma.post.findUnique({
			where: { authorId: author.id, id, version },
		});
		if (!current) return rejectUpdate(id, author.id);
		if (current.published === published) return res.json({ data: current });
		const post = await updatePost(id, author.id, version, {
			published,
			publishedAt: published && !current.publishedAt ? new Date() : undefined,
		});
		res.json({ data: post });
	},
);

const articleFields = {
	author: { select: { name: true } },
	content: true,
	id: true,
	publishedAt: true,
	title: true,
} as const;

posts.get('/posts/:postId', postId, validate(), async (req, res) => {
	const post = await prisma.post.findUnique({
		select: articleFields,
		where: { id: Number(req.params.postId), published: true },
	});
	if (!post) throw new ApiError(404, 'Not found');
	const { author, ...article } = post;
	res.json({ data: { ...article, authorName: author.name } });
});

posts.get('/posts', validate(), async (_req, res) => {
	const list = await prisma.post.findMany({
		orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
		select: articleFields,
		where: { published: true },
	});
	const data = list.map(({ author, content, ...post }) => ({
		...post,
		authorName: author.name,
		commentCount: 0,
		excerpt: Array.from(content).slice(0, 250).join(''),
	}));
	res.json({ data });
});
