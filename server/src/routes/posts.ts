import { Router } from 'express';

import { HttpError } from '../lib/httpError.js';
import { parseId } from '../lib/parseId.js';
import { parsePostInput } from '../lib/parsePostInput.js';
import { prisma } from '../lib/prisma.js';
import {
	authenticate,
	requireAuthenticatedUser,
} from '../middleware/authenticate.js';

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
