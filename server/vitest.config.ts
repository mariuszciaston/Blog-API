import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

import { testDatabaseUrl } from './test/database.js';

// Resolve the application's dotenv settings without importing them into the test environment.
const applicationEnv = { ...process.env };
dotenv.config({
	encoding: process.env.DOTENV_CONFIG_ENCODING,
	override: Boolean(process.env.DOTENV_CONFIG_OVERRIDE),
	path: process.env.DOTENV_CONFIG_PATH,
	processEnv: applicationEnv,
	quiet: true,
});
const settings = dotenv.config({
	path: '.env.test',
	processEnv: {},
	quiet: true,
}).parsed;
const testUrl = testDatabaseUrl(
	process.env.TEST_DATABASE_URL ?? settings?.TEST_DATABASE_URL,
	applicationEnv.DATABASE_URL,
);

export default defineConfig({
	test: {
		env: {
			BLOG_ORIGIN: 'http://localhost:5173',
			COMMENT_RATE_LIMIT_MAX: '100',
			COMMENT_RATE_LIMIT_WINDOW_MS: '60000',
			DASHBOARD_ORIGIN: 'http://localhost:5174',
			DATABASE_URL: testUrl,
			DOTENV_CONFIG_OVERRIDE: '',
			DOTENV_CONFIG_PATH: '.env.test',
			JWT_EXPIRES_IN: '24h',
			JWT_SECRET: 'isolated-test-secret',
			LOGIN_RATE_LIMIT_MAX: '100',
			LOGIN_RATE_LIMIT_WINDOW_MS: '60000',
			TEST_DATABASE_URL: testUrl,
		},
		fileParallelism: false,
		globalSetup: './test/migrate.ts',
	},
});
