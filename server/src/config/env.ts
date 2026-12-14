import dotenv from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

interface RootPackageJson {
	workspaces?: unknown;
}

function findRepositoryEnv(startDir: string): string | undefined {
	let directory = startDir;

	while (directory !== dirname(directory)) {
		const packageJsonPath = join(directory, 'package.json');
		const envPath = join(directory, '.env');

		if (existsSync(packageJsonPath) && existsSync(envPath)) {
			const packageJson = JSON.parse(
				readFileSync(packageJsonPath, 'utf8'),
			) as RootPackageJson;

			if (packageJson.workspaces) {
				return envPath;
			}
		}

		directory = dirname(directory);
	}

	return undefined;
}

const envFile = findRepositoryEnv(dirname(fileURLToPath(import.meta.url)));

if (!envFile) {
	throw new Error('Could not find the repository-root .env file.');
}

dotenv.config({ path: envFile, quiet: true });

const isDev = process.env.NODE_ENV !== 'production';

function readPort(name: string, fallback: number): number {
	const value = Number(process.env[name]);

	return Number.isInteger(value) && value > 0 ? value : fallback;
}

const serverPort = isDev
	? readPort('VITE_SERVER_DEV_PORT', 8080)
	: readPort('VITE_SERVER_PROD_PORT', 8081);
const clientPort = isDev
	? readPort('VITE_CLIENT_DEV_PORT', 5173)
	: readPort('VITE_CLIENT_PROD_PORT', 4173);
const jwtSecret = process.env.JWT_SECRET ?? '';

if (!jwtSecret) {
	throw new Error(
		'JWT_SECRET is missing. Add it to the repository-root .env file.',
	);
}

export const env = {
	clientOrigin: `http://localhost:${clientPort}`,
	databaseUrl: process.env.DATABASE_URL ?? '',
	jwtSecret,
	serverPort,
};
