import type { RequestHandler } from 'express';

import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { body, validationResult } from 'express-validator';
import jwt from 'jsonwebtoken';

import { ApiError } from '../lib/api-error.js';
import { prisma } from '../lib/prisma.js';

const secret = process.env.JWT_SECRET;
if (!secret?.trim()) throw new Error('Missing JWT_SECRET');
const expiresIn = process.env.JWT_EXPIRES_IN ?? '24h';
if (!/^[1-9]\d{0,8}[smhd]$/.test(expiresIn))
	throw new Error('Invalid JWT_EXPIRES_IN');

function positiveInteger(name: string, fallback: number) {
	const value = Number(process.env[name] ?? fallback);
	if (!Number.isInteger(value) || value < 1 || value > 2147483647) {
		throw new Error(`Invalid ${name}`);
	}
	return value;
}

const loginLimit = rateLimit({
	handler: (_req, _res, next) =>
		next(new ApiError(429, 'Too many login attempts')),
	limit: positiveInteger('LOGIN_RATE_LIMIT_MAX', 10),
	windowMs: positiveInteger('LOGIN_RATE_LIMIT_WINDOW_MS', 900000),
});

export const auth = Router();

// Keep unknown emails on the same bcrypt path as provisioned authors.
const dummyHash =
	'$2b$12$fcqwyvPdzYrGf7qWS32bMed4wLYF/7.IP71ERhyT6PtqwcxaZQfuG';

function validate(...allowedFields: string[]): RequestHandler {
	return (req, _res, next) => {
		const input: unknown = req.body;
		const fields = Object.keys(input ?? {});
		if (
			fields.some((field) => !allowedFields.includes(field)) ||
			Object.keys(req.query).length ||
			!validationResult(req).isEmpty()
		) {
			throw new ApiError(400, 'Validation failed');
		}
		next();
	};
}

auth.post(
	'/login',
	loginLimit,
	body('email').isString().bail().trim().notEmpty(),
	body('password').isString(),
	validate('email', 'password'),
	async (req, res) => {
		const { email, password } = req.body as { email: string; password: string };
		const author = await prisma.author.findUnique({
			where: { email: email.toLowerCase() },
		});
		const matches =
			!bcrypt.truncates(password) &&
			(await bcrypt.compare(password, author?.passwordHash ?? dummyHash));
		if (!author || !matches) {
			throw new ApiError(401, 'Invalid credentials');
		}
		const token = jwt.sign({ tokenVersion: author.tokenVersion }, secret, {
			expiresIn: expiresIn as jwt.SignOptions['expiresIn'],
			subject: String(author.id),
		});
		res.json({ data: { token } });
	},
);

function isDatabaseInt(value: unknown, minimum: number): value is number {
	return (
		typeof value === 'number' &&
		Number.isInteger(value) &&
		value >= minimum &&
		value <= 2147483647
	);
}

auth.get('/me', validate(), async (req, res) => {
	const token = /^Bearer +([^ ]+)$/i.exec(req.get('Authorization') ?? '')?.[1];
	const unauthorized = new ApiError(401, 'Unauthorized');
	if (!token) throw unauthorized;

	let claims;
	try {
		claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
	} catch {
		throw unauthorized;
	}
	if (
		typeof claims === 'string' ||
		typeof claims.sub !== 'string' ||
		!Number.isSafeInteger(claims.exp)
	) {
		throw unauthorized;
	}
	const id = Number(claims.sub);
	const version: unknown = claims.tokenVersion;
	if (
		!isDatabaseInt(id, 1) ||
		String(id) !== claims.sub ||
		!isDatabaseInt(version, 0)
	) {
		throw unauthorized;
	}
	const author = await prisma.author.findUnique({
		select: { email: true, id: true, name: true },
		where: { id, tokenVersion: version },
	});
	if (!author) throw unauthorized;
	res.json({ data: author });
});
