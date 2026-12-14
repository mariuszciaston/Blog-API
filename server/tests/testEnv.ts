import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({
	path: fileURLToPath(new URL('../../.env', import.meta.url)),
	quiet: true,
});

const databaseUrl = process.env.DATABASE_URL_TEST;
const developmentUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
	throw new Error(
		'DATABASE_URL_TEST is missing. Add it to the repository-root .env file.',
	);
}

if (databaseUrl === developmentUrl) {
	throw new Error(
		'DATABASE_URL_TEST must point at a database separate from DATABASE_URL.',
	);
}

export const testDatabaseUrl = databaseUrl;
