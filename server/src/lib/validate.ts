import type { RequestHandler } from 'express';

import { body, param, validationResult } from 'express-validator';

import { ApiError } from './api-error.js';

export function textField(field: string, max: number) {
	return body(field)
		.isString()
		.bail()
		.matches(/\S/)
		.not()
		.contains('\0')
		.custom((value: string) => Array.from(value).length <= max);
}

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

function idParam(name: string) {
	return param(name)
		.matches(/^[1-9]\d*$/)
		.isInt({ max: 2147483647 });
}

export const postId = idParam('postId');
export const commentId = idParam('commentId');
