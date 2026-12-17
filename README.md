# Blog-API

## Server integration tests

Use the Node version in `server/.nvmrc` and a local PostgreSQL instance (CI uses 18).
Create a dedicated database owned by your test role. From the repository root, run

```sh
npm ci
npm run prisma:generate -w server
createdb -O test_user blog_test
cp server/.env.test.example server/.env.test
# Edit server/.env.test to use your test role and password.
npm test
```

Replace test_user with your PostgreSQL role. You can also
export `TEST_DATABASE_URL` instead of creating the file. The shell value takes precedence.
Use `localhost` or `127.0.0.1`, an explicit port, the database name `blog_test` and no
query parameters. Reserve this database for tests only.

Each `npm test` validates the target before applying pending Prisma migrations, then
runs Vitest and Supertest with the same database. No development environment files
are required. Run a single file with `npm test -- test/app.test.ts`.

Pull requests also run server and client type checks, workspace lint and the production
build. To reproduce these checks after installation and Prisma generation, run

```sh
npm run type-check -w server
npm exec -w client -- tsc -b
npm run lint --workspaces
npm test
npm run build
```
