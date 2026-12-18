# Blog-API

## Frontends

Copy the root and server `.env.example` files to `.env` in their respective
directories. For existing installs, add both `VITE_DASHBOARD_*` ports to the
root `.env`. Set the database URL and JWT secret in `server/.env`, apply
migrations and provision an author.

`npm run dev` starts the API, public blog (http://localhost:5173) and private
author dashboard (http://localhost:5174). Each app proxies `/api` and requires
its own sign-in. For local preview, run `npm run build` then `npm start` with
`BLOG_ORIGIN` and `DASHBOARD_ORIGIN` set to the preview origins
(http://localhost:4173 and http://localhost:4174 by default).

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

Pull requests also run type checks for all workspaces, workspace lint and the production
build. To reproduce these checks after installation and Prisma generation, run

```sh
npm run type-check -w server
npm exec -w client -- tsc -b
npm exec -w dashboard -- tsc -b
npm run lint --workspaces
npm test
npm run build
```

## Author accounts

Set `DATABASE_URL` in `server/.env`, apply migrations and generate the Prisma client.
Run these interactive commands from the repository root.

| Command                                   | Prompts                                 |
| ----------------------------------------- | --------------------------------------- |
| `npm run author:create -w server`         | Display name, email and hidden password |
| `npm run author:reset-password -w server` | Current email and hidden new password   |
| `npm run author:rename -w server`         | Current email and new display name      |
| `npm run author:email -w server`          | Current email and new email             |

Display names may repeat and must contain 1–50 characters after trimming.
Emails are trimmed, lowercased and unique. Passwords preserve spaces and must
fit within bcrypt's 72-byte UTF-8 limit.

A successful reset immediately invalidates all of that author's existing tokens.
Signing out only removes the token from the local application.
