import { HttpError } from './httpError.js';
import { requireJsonObject } from './requireJsonObject.js';

export function parsePublishInput(body: unknown): boolean {
	const { published } = requireJsonObject(body);

	if (typeof published !== 'boolean') {
		throw new HttpError(400, 'Validation failed.', {
			published: 'Published must be a boolean.',
		});
	}

	return published;
}
