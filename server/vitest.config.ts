import { defineConfig } from 'vitest/config';

import { testDatabaseUrl } from './tests/testEnv.js';

export default defineConfig({
	test: {
		env: { DATABASE_URL: testDatabaseUrl },
		environment: 'node',
		fileParallelism: false,
		globalSetup: ['./tests/globalSetup.ts'],
	},
});
