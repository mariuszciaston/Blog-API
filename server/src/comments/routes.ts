import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import type { Prisma } from '../../generated/prisma/client.js';

import { requireAuthor } from '../auth/routes.js';
import { positiveInteger } from '../config.js';
import { ApiError } from '../lib/api-error.js';
import { prisma } from '../lib/prisma.js';
import {
	textField,
	validate,
	postId as validatePostId,
} from '../lib/validate.js';

export const comments = Router();
const path = '/posts/:postId/comments';
const fields = {
	author: { select: { id: true, name: true } },
	authorName: true,
	content: true,
	createdAt: true,
	id: true,
} as const;

function display(
	{
		author,
		authorName,
		...comment
	}: Prisma.CommentGetPayload<{ select: typeof fields }>,
	postAuthorId: number,
) {
	if (!author) return { ...comment, authorName: authorName ?? 'Anonymous' };
	return {
		...comment,
		authorName: author.name,
		badge: author.id === postAuthorId ? 'Post author' : 'Author',
	};
}

comments.get(path, validatePostId, validate(), async (req, res) => {
	const post = await prisma.post.findUnique({
		select: {
			authorId: true,
			comments: {
				orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
				select: fields,
			},
		},
		where: { id: Number(req.params.postId), published: true },
	});
	if (!post) throw new ApiError(404, 'Not found');
	res.json({
		data: post.comments.map((comment) => display(comment, post.authorId)),
	});
});

const submissionLimit = rateLimit({
	handler: (_req, _res, next) =>
		next(new ApiError(429, 'Too many comment submissions')),
	limit: positiveInteger('COMMENT_RATE_LIMIT_MAX', 30),
	windowMs: positiveInteger('COMMENT_RATE_LIMIT_WINDOW_MS', 900000),
});

comments.post(
	path,
	submissionLimit,
	validatePostId,
	textField('content', 2000),
	textField('authorName', 50).optional(),
	validate('content', 'authorName'),
	async (req, res) => {
		const author =
			req.get('Authorization') === undefined ? null : await requireAuthor(req);
		const { authorName, content } = req.body as {
			authorName?: string;
			content: string;
		};
		if (author && authorName !== undefined)
			throw new ApiError(400, 'Validation failed');
		const postId = Number(req.params.postId);
		const data = await prisma.$transaction(async (tx) => {
			// Hold publication status stable until the comment is saved.
			const [post] = await tx.$queryRaw<
				{ authorId: number }[]
			>`SELECT "authorId" FROM "Post" WHERE id = ${postId} AND published FOR SHARE`;
			if (!post) throw new ApiError(404, 'Not found');
			const comment = await tx.comment.create({
				data: { authorId: author?.id, authorName, content, postId },
				select: fields,
			});
			return display(comment, post.authorId);
		});
		res.status(201).json({ data });
	},
);
