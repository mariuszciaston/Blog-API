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

posts.post(
	'/posts',
	textField('title', 200),
	textField('content', 100_000),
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

posts.get(
	'/me/posts/:postId',
	param('postId')
		.matches(/^[1-9]\d*$/)
		.isInt({ max: 2147483647 }),
	validate(),
	async (req, res) => {
		const author = await requireAuthor(req);
		const post = await prisma.post.findUnique({
			where: { authorId: author.id, id: Number(req.params.postId) },
		});
		if (!post) throw new ApiError(404, 'Not found');
		res.json({ data: post });
	},
);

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
