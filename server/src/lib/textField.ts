export interface TextField {
	label: string;
	maxLength: number;
	name: string;
}

export function readString(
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

export function rejectUnexpectedFields(
	record: Record<string, unknown>,
	allowedFields: Set<string>,
	fields: Map<string, string>,
): void {
	for (const field of Object.keys(record)) {
		if (!allowedFields.has(field)) {
			fields.set(field, `${field} cannot be set by the client.`);
		}
	}
}
