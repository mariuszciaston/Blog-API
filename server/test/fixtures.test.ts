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
		expect(await prisma.author.findUnique({ where: { email } })).toBeNull();
		const { id } = await prisma.author.create({
			data: { email, name: 'Fixture', passwordHash: 'unused' },
		});
		onTestFinished(async () => {
			await prisma.author.delete({ where: { id } });
		});
	},
);
