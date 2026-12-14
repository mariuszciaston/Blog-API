import { HttpError } from './httpError.js';

// PostgreSQL integer identifiers cannot exceed this range, so larger values are malformed.
const maxDatabaseId = 2_147_483_647;

export function parseId(value: string, resource: string): number {
	const id = Number(value);

	if (!/^[1-9]\d*$/.test(value) || id > maxDatabaseId) {
		throw new HttpError(400, `${resource} id must be a positive integer.`);
	}

	return id;
}
