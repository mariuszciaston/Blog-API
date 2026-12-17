import type { RequestHandler } from 'express';

import { validationResult } from 'express-validator';

import { ApiError } from './api-error.js';

export function validate(...allowedFields: string[]): RequestHandler {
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
