import { HttpError } from './httpError.js';

interface TextField {
	label: string;
	maxLength: number;
	name: string;
}

const title = {
	label: 'Title',
	maxLength: 200,
	name: 'title',
} satisfies TextField;
const content = {
	label: 'Content',
	maxLength: 10_000,
	name: 'content',
} satisfies TextField;
const textFields = [title, content];
const allowedFields = new Set(textFields.map(({ name }) => name));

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
	const fields = new Map<string, string>();

	for (const field of Object.keys(record)) {
		if (!allowedFields.has(field)) {
			fields.set(field, `${field} cannot be set by the client.`);
		}
	}

	const parsed = {
		content: readString(record[content.name], content, fields),
		title: readString(record[title.name], title, fields),
	};

	if (fields.size > 0) {
		throw new HttpError(400, 'Validation failed.', Object.fromEntries(fields));
	}

	return parsed;
}

function readString(
	value: unknown,
	field: TextField,
	fields: Map<string, string>,
): string {
	if (value === null || value === undefined) {
		fields.set(field.name, `${field.label} is required.`);

		return '';
	}

	if (typeof value !== 'string') {
		fields.set(field.name, `${field.label} must be a string.`);

		return '';
	}

	const trimmed = value.trim();

	if (!trimmed) {
		fields.set(field.name, `${field.label} is required.`);

		return '';
	}

	if (trimmed.length > field.maxLength) {
		fields.set(
			field.name,
			`${field.label} must be at most ${field.maxLength} characters.`,
		);
	}

	return trimmed;
}
