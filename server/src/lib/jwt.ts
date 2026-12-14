import jwt from 'jsonwebtoken';

import { env } from '../config/env.js';

const tokenLifetime = '7d';
const tokenLifetimeSeconds = 7 * 24 * 60 * 60;

export function signAuthToken(userId: number): string {
	return jwt.sign({}, env.jwtSecret, {
		expiresIn: tokenLifetime,
		subject: String(userId),
	});
}

export function verifyAuthToken(token: string): null | number {
	try {
		const payload = jwt.verify(token, env.jwtSecret);

		if (typeof payload === 'string') {
			return null;
		}

		const { exp, iat, sub } = payload;

		if (
			typeof sub !== 'string' ||
			!/^\d+$/.test(sub) ||
			typeof iat !== 'number' ||
			typeof exp !== 'number' ||
			exp <= iat ||
			exp - iat > tokenLifetimeSeconds
		) {
			return null;
		}

		const userId = Number(sub);

		return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
	} catch {
		return null;
	}
}
