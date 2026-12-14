export type FieldErrors = Record<string, string>;

export class HttpError extends Error {
	readonly fields: FieldErrors | undefined;
	readonly status: number;

	constructor(status: number, message: string, fields?: FieldErrors) {
		super(message);
		this.name = 'HttpError';
		this.status = status;
		this.fields = fields;
	}
}
