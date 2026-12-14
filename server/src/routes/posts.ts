import { Router } from 'express';

import { HttpError } from '../lib/httpError.js';
import { parseId } from '../lib/parseId.js';
import { prisma } from '../lib/prisma.js';

const postSelect = {
	author: { select: { id: true, name: true } },
	content: true,
	createdAt: true,
	id: true,
	published: true,
	title: true,
	updatedAt: true,
} as const;

export const postsRouter = Router();

postsRouter.get('/', async (_request, response) => {
	const posts = await prisma.post.findMany({
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		select: postSelect,
		where: { published: true },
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
