import type { NextFunction, Request, Response } from 'express';

import { HttpError } from '../lib/httpError.js';

export function errorHandler(
	error: unknown,
	_request: Request,
	response: Response,
	_next: NextFunction,
): void {
	if (error instanceof HttpError) {
		response.status(error.status).json({
			error: {
				...(error.fields ? { fields: error.fields } : {}),
				message: error.message,
			},
		});
		return;
	}

	console.error(error);
	response.status(500).json({ error: { message: 'Internal server error.' } });
}

export function notFoundHandler(_request: Request, response: Response): void {
	response.status(404).json({ error: { message: 'Not found.' } });
}
