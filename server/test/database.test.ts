import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, expect, test } from 'vitest';

const testUrl = 'postgresql://localhost:1/blog_test';
const applicationUrl = 'postgresql://localhost:1/blog';

// Keep the developer's .env and .env.test out of the child processes.
const cwd = mkdtempSync(join(tmpdir(), 'blog-test-'));
afterAll(() => rmSync(cwd, { recursive: true }));

function expectRejected(env: NodeJS.ProcessEnv) {
	const config = resolve(import.meta.dirname, '../vitest.config.ts');
	const result = spawnSync(
		'vitest',
		['run', '--config', config, 'test/app.test.ts'],
		{
			cwd,
			encoding: 'utf8',
			env: { ...process.env, DOTENV_CONFIG_PATH: '.env', ...env },
		},
	);

	if (result.error) throw result.error;
	expect(result.status).toBe(1);
	expect(result.stderr).toContain('Error: TEST_DATABASE_URL');
	expect(result.stderr).not.toContain('Loaded Prisma config');
}

test.each([
	['missing', undefined, applicationUrl],
	['empty', '', applicationUrl],
	['development', applicationUrl, applicationUrl],
	['remote', 'postgresql://remote.example:1/blog_test', applicationUrl],
	['database override', testUrl + '?dbname=blog', applicationUrl],
	['same database', testUrl, 'postgres://dev@127.0.0.1/blog_test'],
	['implicit database', testUrl, 'postgres://blog_test@localhost:1'],
])(
	'test runner rejects %s before starting Prisma',
	(_, target, databaseUrl) => {
		expectRejected({ DATABASE_URL: databaseUrl, TEST_DATABASE_URL: target });
	},
);

test('rejects the application database selected by a custom dotenv file', () => {
	writeFileSync(join(cwd, '.env.dev'), `DATABASE_URL=${testUrl}\n`);
	expectRejected({
		DATABASE_URL: applicationUrl,
		DOTENV_CONFIG_OVERRIDE: 'true',
		DOTENV_CONFIG_PATH: '.env.dev',
		TEST_DATABASE_URL: testUrl,
	});
});
