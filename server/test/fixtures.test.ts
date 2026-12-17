import { afterAll, expect, test } from 'vitest';

import { databaseUrl } from '../src/config.js';
import { prisma } from '../src/lib/prisma.js';
import { testDatabaseUrl } from './database.js';

afterAll(async () => prisma.$disconnect());

test(
	'each run can create the same unique fixture',
	{ repeats: 1 },
	async ({ onTestFinished }) => {
		expect(databaseUrl).toBe(testDatabaseUrl(process.env.TEST_DATABASE_URL));
		const email = 'fixture@example.test';
		expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
		const { id } = await prisma.user.create({ data: { email } });
		onTestFinished(async () => {
			await prisma.user.delete({ where: { id } });
		});
	},
);
