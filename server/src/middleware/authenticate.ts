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

function parseBearerToken(header: string): null | string {
	const match = bearerTokenPattern.exec(header);

	return match?.[1] ?? null;
}

async function resolveHeaderUser(
	header: string,
): Promise<AuthenticatedUser | null> {
	const token = parseBearerToken(header);

	return token === null ? null : resolveTokenUser(token);
}

async function resolveTokenUser(
	token: string,
): Promise<AuthenticatedUser | null> {
	const userId = verifyAuthToken(token);

	if (userId === null) {
		return null;
	}

	return prisma.user.findUnique({
		select: { email: true, id: true, name: true },
		where: { id: userId },
	});
}

export const authenticate: RequestHandler = async (
	request,
	_response,
	next,
) => {
	const header = request.header('authorization');
	const user = header === undefined ? null : await resolveHeaderUser(header);

	if (!user) {
		throw new HttpError(401, 'Authentication required.');
	}

	request.user = user;
	next();
};

// Anonymous callers are welcome (no header), but a header that is present and
// invalid must fail rather than silently degrade to an anonymous identity.
export const optionalAuthenticate: RequestHandler = async (
	request,
	_response,
	next,
) => {
	const header = request.header('authorization');

	if (header === undefined) {
		next();
		return;
	}

	const user = await resolveHeaderUser(header);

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
