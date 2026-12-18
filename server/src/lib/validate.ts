import type { RequestHandler } from 'express';

import { body, param, validationResult } from 'express-validator';

import { ApiError } from './api-error.js';

export function textField(field: string, max: number) {
	return body(field, `Expected nonblank text up to ${max} characters`)
		.isString()
		.bail()
		.matches(/\S/)
		.not()
		.contains('\0')
		.custom((value: string) => Array.from(value).length <= max);
}

export function validate(...allowedFields: string[]): RequestHandler {
	return (req, _res, next) => {
		const errors = validationResult(req);
		if (!errors.isEmpty()) {
			const details = errors.formatWith((error) => String(error.msg)).mapped();
			throw new ApiError(400, 'Validation failed', details);
		}
		const input: unknown = req.body;
		const fields = Object.keys(input ?? {});
		if (
			fields.some((field) => !allowedFields.includes(field)) ||
			Object.keys(req.query).length
		) {
			throw new ApiError(400, 'Validation failed');
		}
		next();
	};
}

function idParam(name: string) {
	return param(name)
		.matches(/^[1-9]\d*$/)
		.isInt({ max: 2147483647 });
}

export const postId = idParam('postId');
export const commentId = idParam('commentId');
