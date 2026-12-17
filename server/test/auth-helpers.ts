import type { Response } from 'supertest';

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { expect } from 'vitest';

import { prisma } from '../src/lib/prisma.js';

export async function createAuthor(
	email: string,
	password: string,
	tokenVersion = 0,
) {
	return prisma.author.create({
		data: {
			email,
			name: 'Author',
			passwordHash: await bcrypt.hash(password, 4),
			tokenVersion,
		},
	});
}

export function readToken(
	response: Response,
	startedAt: number,
	lifetime: number,
) {
	const finishedAt = Date.now();
	const { token } = (response.body as { data: { token: string } }).data;
	expect(response.body).toEqual({ data: { token } });
	const { exp, iat, ...claims } = jwt.verify(
		token,
		process.env.JWT_SECRET!,
	) as jwt.JwtPayload;
	expect(iat).toBeGreaterThanOrEqual(Math.floor(startedAt / 1000));
	expect(iat).toBeLessThanOrEqual(Math.floor(finishedAt / 1000));
	expect(exp).toBe(iat! + lifetime);
	return { claims, token };
}
