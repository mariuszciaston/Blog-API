import type { TestProject } from 'vitest/node';

import { execFileSync } from 'node:child_process';

export default function setup(project: TestProject) {
	execFileSync('prisma', ['migrate', 'deploy'], {
		env: { ...process.env, ...project.config.env },
		stdio: 'inherit',
	});
}
