import { HttpError } from './httpError.js';
import { requireJsonObject } from './requireJsonObject.js';
import {
	readString,
	rejectUnexpectedFields,
	type TextField,
} from './textField.js';

const content = {
	label: 'Content',
	maxLength: 1_000,
	name: 'content',
} satisfies TextField;
const authorName = {
	label: 'Author name',
	maxLength: 200,
	name: 'authorName',
} satisfies TextField;
const allowedFields = new Set([authorName.name, content.name]);

export interface CommentFields {
	authorName: null | string;
	content: string;
}

export interface CommentInputOptions {
	ignoreAuthorName?: boolean;
}

export function parseCommentInput(
	body: unknown,
	options: CommentInputOptions = {},
): CommentFields {
	const record = requireJsonObject(body);
	const fields = new Map<string, string>();

	rejectUnexpectedFields(record, allowedFields, fields);

	const parsed = {
		authorName: options.ignoreAuthorName
			? null
			: readAuthorName(record.authorName, fields),
		content: readString(record.content, content, fields),
	};

	if (fields.size > 0) {
		throw new HttpError(400, 'Validation failed.', Object.fromEntries(fields));
	}

	return parsed;
}

// The display name is optional: a missing, null, or blank name means the
// comment is nameless rather than invalid.
function readAuthorName(
	value: unknown,
	fields: Map<string, string>,
): null | string {
	if (value === null || value === undefined) {
		return null;
	}

	if (typeof value !== 'string') {
		fields.set(authorName.name, `${authorName.label} must be a string.`);

		return null;
	}

	const trimmed = value.trim();

	if (!trimmed) {
		return null;
	}

	if (trimmed.length > authorName.maxLength) {
		fields.set(
			authorName.name,
			`${authorName.label} must be at most ${authorName.maxLength} characters.`,
		);
	}

	return trimmed;
}
