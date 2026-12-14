import { HttpError } from './httpError.js';
import { requireJsonObject } from './requireJsonObject.js';
import {
	readString,
	rejectUnexpectedFields,
	type TextField,
} from './textField.js';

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
	const record = requireJsonObject(body);
	const fields = new Map<string, string>();

	rejectUnexpectedFields(record, allowedFields, fields);

	const parsed = {
		content: readString(record[content.name], content, fields),
		title: readString(record[title.name], title, fields),
	};

	if (fields.size > 0) {
		throw new HttpError(400, 'Validation failed.', Object.fromEntries(fields));
	}

	return parsed;
}
