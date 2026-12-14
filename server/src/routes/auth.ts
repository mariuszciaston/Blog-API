import bcrypt from 'bcryptjs';
import { Router } from 'express';

import { HttpError } from '../lib/httpError.js';
import { signAuthToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import {
	authenticate,
	requireAuthenticatedUser,
} from '../middleware/authenticate.js';

const dummyPasswordHash =
	'$2b$12$55leALNtdME9jlrupyyuDOU/1Tp5f38SiuLooDp0uQFxU6iEC8A46';

export const authRouter = Router();

authRouter.post('/login', async (request, response) => {
	const body: unknown = request.body;

	if (typeof body !== 'object' || body === null) {
		throw new HttpError(400, 'Email and password are required.');
	}

	const { email, password } = body as {
		email?: unknown;
		password?: unknown;
	};

	if (
		typeof email !== 'string' ||
		typeof password !== 'string' ||
		!email.trim() ||
		!password
	) {
		throw new HttpError(400, 'Email and password are required.');
	}

	const user = await prisma.user.findUnique({
		where: { email: email.trim() },
	});
	const passwordMatches = await bcrypt.compare(
		password,
		user?.passwordHash ?? dummyPasswordHash,
	);

	if (!user || !passwordMatches) {
		throw new HttpError(401, 'Invalid email or password.');
	}

	response.json({ token: signAuthToken(user.id) });
});

authRouter.get('/me', authenticate, (request, response) => {
	response.json(requireAuthenticatedUser(request));
});
