import 'dotenv/config';

export const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('Missing DATABASE_URL');

const database = URL.parse(databaseUrl);
if (
	!database?.hostname ||
	!['postgres:', 'postgresql:'].includes(database.protocol)
) {
	throw new Error('Invalid PostgreSQL DATABASE_URL');
}

export function getOrigin(name: string) {
	const value = process.env[name];
	if (!value) throw new Error(`Missing ${name}`);

	const url = URL.parse(value);
	if (
		!url ||
		!['http:', 'https:'].includes(url.protocol) ||
		url.origin !== value
	) {
		throw new Error(
			`Invalid ${name}. Expected an origin like http://localhost:5173`,
		);
	}

	return value;
}

export function positiveInteger(name: string, fallback: number) {
	const value = Number(process.env[name] ?? fallback);
	if (!Number.isInteger(value) || value < 1 || value > 2147483647) {
		throw new Error(`Invalid ${name}`);
	}
	return value;
}
