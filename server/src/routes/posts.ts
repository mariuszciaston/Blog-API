import { type Request, Router } from 'express';

import { HttpError } from '../lib/httpError.js';
import { parseCommentInput } from '../lib/parseCommentInput.js';
import { parseId } from '../lib/parseId.js';
import { parsePostInput } from '../lib/parsePostInput.js';
import { parsePublishInput } from '../lib/parsePublishInput.js';
import { prisma } from '../lib/prisma.js';
import {
	authenticate,
	optionalAuthenticate,
	requireAuthenticatedUser,
} from '../middleware/authenticate.js';

function readCommentId(request: Request): number {
	const { commentId } = request.params;

	return parseId(typeof commentId === 'string' ? commentId : '', 'Comment');
}

function readPostId(request: Request): number {
	const { postId } = request.params;

	return parseId(typeof postId === 'string' ? postId : '', 'Post');
}

const postSelect = {
	author: { select: { id: true, name: true } },
	content: true,
	createdAt: true,
	id: true,
	published: true,
	title: true,
	updatedAt: true,
} as const;

const postOrderBy = [{ createdAt: 'desc' }, { id: 'desc' }] as const;

const commentSelect = {
	author: { select: { id: true, name: true } },
	authorName: true,
	content: true,
	createdAt: true,
	id: true,
} as const;

const commentOrderBy = [{ createdAt: 'asc' }, { id: 'asc' }] as const;

async function requireOwnedPostId(request: Request): Promise<number> {
	const user = requireAuthenticatedUser(request);
	const postId = readPostId(request);
	const post = await prisma.post.findUnique({
		select: { authorId: true, published: true },
		where: { id: postId },
	});

	if (!post) {
		throw new HttpError(404, 'Post not found.');
	}

	if (post.authorId !== user.id) {
		// Another author's published post is forbidden; their draft stays invisible.
		if (post.published) {
			throw new HttpError(403, 'You can only modify your own posts.');
		}

		throw new HttpError(404, 'Post not found.');
	}

	return postId;
}

export const postsRouter = Router();

postsRouter.get('/', async (_request, response) => {
	const posts = await prisma.post.findMany({
		orderBy: [...postOrderBy],
		select: postSelect,
		where: { published: true },
	});

	response.json(posts);
});

postsRouter.post('/', authenticate, async (request, response) => {
	const user = requireAuthenticatedUser(request);
	const { content, title } = parsePostInput(request.body);

	const post = await prisma.post.create({
		data: {
			authorId: user.id,
			content,
			title,
		},
		select: postSelect,
	});

	response.status(201).json(post);
});

postsRouter.get('/mine', authenticate, async (request, response) => {
	const user = requireAuthenticatedUser(request);

	const posts = await prisma.post.findMany({
		orderBy: [...postOrderBy],
		select: postSelect,
		where: { authorId: user.id },
	});

	response.json(posts);
});

postsRouter.get('/:postId/comments', async (request, response) => {
	const postId = parseId(request.params.postId, 'Post');
	const post = await prisma.post.findFirst({
		select: { id: true },
		where: { id: postId, published: true },
	});

	if (!post) {
		throw new HttpError(404, 'Post not found.');
	}

	const comments = await prisma.comment.findMany({
		orderBy: [...commentOrderBy],
		select: commentSelect,
		where: { postId: post.id },
	});

	response.json(comments);
});

postsRouter.post(
	'/:postId/comments',
	optionalAuthenticate,
	async (request, response) => {
		const postId = readPostId(request);
		const post = await prisma.post.findFirst({
			select: { id: true },
			where: { id: postId, published: true },
		});

		if (!post) {
			throw new HttpError(404, 'Post not found.');
		}

		const user = request.user;
		const { authorName, content } = parseCommentInput(request.body, {
			ignoreAuthorName: user !== undefined,
		});

		const comment = await prisma.comment.create({
			data: {
				authorId: user?.id ?? null,
				// A registered author is attributed by the account, never the body.
				authorName,
				content,
				postId: post.id,
			},
			select: commentSelect,
		});

		response.status(201).json(comment);
	},
);

postsRouter.delete(
	'/:postId/comments/:commentId',
	authenticate,
	async (request, response) => {
		const user = requireAuthenticatedUser(request);
		const postId = readPostId(request);
		const commentId = readCommentId(request);

		const post = await prisma.post.findUnique({
			select: { authorId: true },
			where: { id: postId },
		});

		if (!post) {
			throw new HttpError(404, 'Post not found.');
		}

		const comment = await prisma.comment.findFirst({
			select: { authorId: true, id: true },
			where: { id: commentId, postId },
		});

		if (!comment) {
			throw new HttpError(404, 'Comment not found.');
		}

		// The comment author moderates their own words; the post author moderates
		// everything under their post.
		if (comment.authorId !== user.id && post.authorId !== user.id) {
			throw new HttpError(
				403,
				'You can only delete your own comment or comments on your own post.',
			);
		}

		await prisma.comment.delete({ where: { id: comment.id } });

		response.status(204).end();
	},
);

postsRouter.get('/:postId', async (request, response) => {
	const postId = parseId(request.params.postId, 'Post');
	const post = await prisma.post.findFirst({
		select: postSelect,
		where: { id: postId, published: true },
	});

	if (!post) {
		throw new HttpError(404, 'Post not found.');
	}

	response.json(post);
});

postsRouter.put('/:postId', authenticate, async (request, response) => {
	const postId = await requireOwnedPostId(request);
	const { content, title } = parsePostInput(request.body);

	const post = await prisma.post.update({
		data: { content, title },
		select: postSelect,
		where: { id: postId },
	});

	response.json(post);
});

postsRouter.delete('/:postId', authenticate, async (request, response) => {
	const postId = await requireOwnedPostId(request);

	await prisma.post.delete({ where: { id: postId } });

	response.status(204).end();
});

postsRouter.patch(
	'/:postId/publish',
	authenticate,
	async (request, response) => {
		const postId = await requireOwnedPostId(request);
		const published = parsePublishInput(request.body);

		const post = await prisma.post.update({
			data: { published },
			select: postSelect,
			where: { id: postId },
		});

		response.json(post);
	},
);
