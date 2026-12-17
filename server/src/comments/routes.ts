import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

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
	authorName: true,
	content: true,
	createdAt: true,
	id: true,
} as const;

function display(comment: { authorName: null | string }) {
	return { ...comment, authorName: comment.authorName ?? 'Anonymous' };
}

comments.get(path, validatePostId, validate(), async (req, res) => {
	const post = await prisma.post.findUnique({
		select: {
			comments: {
				orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
				select: fields,
			},
		},
		where: { id: Number(req.params.postId), published: true },
	});
	if (!post) throw new ApiError(404, 'Not found');
	res.json({ data: post.comments.map(display) });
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
		const signedIn = req.get('Authorization') !== undefined;
		if (signedIn) await requireAuthor(req);
		const { authorName, content } = req.body as {
			authorName?: string;
			content: string;
		};
		const postId = Number(req.params.postId);
		const comment = await prisma.$transaction(async (tx) => {
			// Hold publication status stable until the comment is saved.
			const posts = await tx.$queryRaw<
				{ id: number }[]
			>`SELECT id FROM "Post" WHERE id = ${postId} AND published FOR SHARE`;
			if (!posts.length) throw new ApiError(404, 'Not found');
			if (signedIn) throw new ApiError(403, 'Guest submissions only');
			return tx.comment.create({
				data: { authorName, content, postId },
				select: fields,
			});
		});
		res.status(201).json({ data: display(comment) });
	},
);
