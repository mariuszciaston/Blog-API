import { HttpError } from './httpError.js';

const maxDatabaseId = 2_147_483_647;

export function parseId(value: string, resource: string): number {
	const id = Number(value);

	if (!/^\d+$/.test(value) || id < 1 || id > maxDatabaseId) {
		throw new HttpError(400, `${resource} id must be a positive integer.`);
	}

	return id;
}
