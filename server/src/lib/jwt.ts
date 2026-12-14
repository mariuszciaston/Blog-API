import jwt from 'jsonwebtoken';

import { env } from '../config/env.js';

const tokenLifetime = '7d';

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

		const userId = Number(payload.sub);

		return Number.isInteger(userId) && userId > 0 ? userId : null;
	} catch {
		return null;
	}
}
