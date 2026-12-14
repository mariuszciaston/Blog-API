import { HttpError } from './httpError.js';

export function requireJsonObject(body: unknown): Record<string, unknown> {
	if (typeof body !== 'object' || body === null || Array.isArray(body)) {
		throw new HttpError(400, 'Validation failed.', {
			body: 'Request body must be a JSON object.',
		});
	}

	return body as Record<string, unknown>;
}
