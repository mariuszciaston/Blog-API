import type { Request, RequestHandler } from 'express';

import { HttpError } from '../lib/httpError.js';
import { verifyAuthToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';

const bearerTokenPattern = /^Bearer (\S+)$/i;

export interface AuthenticatedUser {
	email: string;
	id: number;
	name: string;
}

function readBearerToken(request: Request): null | string {
	const header = request.header('authorization');

	if (!header) {
		return null;
	}

	const match = bearerTokenPattern.exec(header);

	return match?.[1] ?? null;
}

export const authenticate: RequestHandler = async (
	request,
	_response,
	next,
) => {
	const token = readBearerToken(request);
	const userId = token ? verifyAuthToken(token) : null;

	if (userId === null) {
		throw new HttpError(401, 'Authentication required.');
	}

	const user = await prisma.user.findUnique({
		select: { email: true, id: true, name: true },
		where: { id: userId },
	});

	if (!user) {
		throw new HttpError(401, 'Authentication required.');
	}

	request.user = user;
	next();
};

export function requireAuthenticatedUser(request: Request): AuthenticatedUser {
	if (!request.user) {
		throw new HttpError(401, 'Authentication required.');
	}

	return request.user;
}
