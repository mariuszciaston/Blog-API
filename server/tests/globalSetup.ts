import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { testDatabaseUrl } from './testEnv.js';

const serverDir = fileURLToPath(new URL('..', import.meta.url));

export default function setup(): void {
	execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
		cwd: serverDir,
		env: { ...process.env, DATABASE_URL: testDatabaseUrl },
		stdio: 'inherit',
	});
}
