import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../../generated/prisma/client.js';
import { env } from '../config/env.js';

if (!env.databaseUrl) {
	throw new Error(
		'DATABASE_URL is missing. Add it to the repository-root .env file.',
	);
}

const adapter = new PrismaPg({ connectionString: env.databaseUrl });
const prisma = new PrismaClient({ adapter });

export { prisma };
