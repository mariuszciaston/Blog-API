import { HttpError } from './httpError.js';

const titleMaxLength = 200;
const contentMaxLength = 10_000;
const allowedFields = new Set(['content', 'title']);

export interface PostFields {
	content: string;
	title: string;
}

export function parsePostInput(body: unknown): PostFields {
	if (typeof body !== 'object' || body === null || Array.isArray(body)) {
		throw new HttpError(400, 'Validation failed.', {
			body: 'Request body must be a JSON object.',
		});
	}

	const record = body as Record<string, unknown>;
	const fields: Record<string, string> = {};

	for (const field of Object.keys(record)) {
		if (!allowedFields.has(field)) {
			fields[field] = `${field} cannot be set by the client.`;
		}
	}

	const title = readString(
		record.title,
		'title',
		'Title',
		titleMaxLength,
		fields,
	);
	const content = readString(
		record.content,
		'content',
		'Content',
		contentMaxLength,
		fields,
	);

	if (Object.keys(fields).length > 0) {
		throw new HttpError(400, 'Validation failed.', fields);
	}

	return { content, title };
}

function readString(
	value: unknown,
	field: string,
	label: string,
	maxLength: number,
	fields: Record<string, string>,
): string {
	if (typeof value !== 'string' || !value.trim()) {
		fields[field] = `${label} is required.`;

		return '';
	}

	const trimmed = value.trim();

	if (trimmed.length > maxLength) {
		fields[field] = `${label} must be at most ${maxLength} characters.`;
	}

	return trimmed;
}
