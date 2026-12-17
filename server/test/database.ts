export function testDatabaseUrl(testUrl?: string, applicationUrl?: string) {
	// Keep Prisma and pg on the same local database. Query parameters can override URL fields.
	if (
		!testUrl ||
		!/^postgres(?:ql)?:\/\/(?:[\w.%~-]+(?::[\w.%~-]+)?@)?(?:localhost|127\.0\.0\.1):\d+\/blog_test$/.test(
			testUrl,
		) ||
		!URL.canParse(testUrl) ||
		new URL(testUrl).port === '0'
	) {
		throw new Error(
			'TEST_DATABASE_URL must point to a dedicated local blog_test database',
		);
	}

	if (applicationUrl) {
		const url = new URL(applicationUrl);
		if (
			!url.pathname ||
			url.pathname === '/' ||
			decodeURIComponent(url.pathname) === '/blog_test' ||
			url.searchParams.has('dbname')
		) {
			throw new Error('TEST_DATABASE_URL must be separate from DATABASE_URL');
		}
	}

	return testUrl;
}
