# AGENTS.md

## Scope and simplicity

- Make the smallest change that solves the stated problem.
- Do not change unrelated files or configuration along the way.
- Before reporting, read your whole diff and remove anything you cannot justify by the task: duplicated or dead code, unrelated formatting and comment moves.
- If the work grows into several independent capabilities, propose splitting it into separate commits before continuing.
- When fixing a pattern, search the repository for other instances and fix them all, or list the remaining ones.

## Repo shape

Run npm commands from the root of this three-workspace monorepo.

- `server/` serves the Express 5 API with Prisma 7 and PostgreSQL. `server/src/app.ts` exports the app for Supertest. Only `server/src/server.ts` starts the listener.
- `client/` is the public blog for reading published posts and commenting as a guest or signed-in author.
- `dashboard/` is the private author app for drafting, previewing, editing, publishing, unpublishing, moderating discussions and permanently deleting posts.
- Both React apps use Vite, Tailwind and React Compiler. `vite.shared.ts` proxies relative `/api` requests in development and preview. Each app stores its own bearer token and requires a separate sign-in.

## Local setup

1. Use Node 24 as pinned in `server/.nvmrc` and run `npm ci` with the root lockfile.
2. Run `npm run prisma:generate -w server` before type checks, lint or running the server, and again after schema changes. The generated client in `server/generated/prisma/` is gitignored.
3. For local development, copy the root and server `.env.example` files to `.env` in their respective directories if missing. Keep both apps' `VITE_*` ports in the root file. Configure `DATABASE_URL`, `JWT_SECRET`, API ports and both allowed origins in `server/.env`.
4. Apply migrations to the development database with `npm run prisma:deploy -w server`. For schema changes, create a migration with `npm run prisma:migrate -w server`. `db:reset` restarts the PostgreSQL service. `db:wipe` runs `prisma:reset`, which deletes data and reapplies migrations to the configured development database after confirmation.
5. Provision an author with `npm run author:create -w server`. See `README.md` for rename, email and password reset commands. Alternatively, `npm run prisma:seed -w server` uses `SEED_AUTHOR_EMAIL` and `SEED_AUTHOR_PASSWORD` only when the Author table is empty.

## Running and verifying changes

- `npm run dev` starts the API (8080), blog (5173) and dashboard (5174). `npm run db+dev` first starts the system PostgreSQL service via sudo.
- For local preview, set `BLOG_ORIGIN` and `DASHBOARD_ORIGIN` to the preview origins (default `http://localhost:4173` and `http://localhost:4174`). Run `npm run build` then `npm start` for the compiled API (8081) and both Vite previews.
- Server integration tests use Vitest, Supertest and a dedicated PostgreSQL database. Export `TEST_DATABASE_URL` or configure `server/.env.test` from `server/.env.test.example`. Use `localhost` or `127.0.0.1`, an explicit port, database `blog_test` and no query parameters. Keep it separate from `DATABASE_URL`. Tests need no development env files.
- `npm test` validates the target and applies migrations before running the suite. Run one file with `npm test -- test/app.test.ts`. For frontend changes, exercise the affected flows in the relevant app.
- To reproduce pull request CI (`.github/workflows/ci.yml`), follow the checks in `README.md` under Server integration tests. CI uses PostgreSQL 18, type-checks all three workspaces, runs `npm run lint --workspaces`, tests and builds.
- Scope formatting to changed files. Root `npm run format` rewrites the whole repository.

## API and domain changes

- For the original Odin Project assignment and API lessons, see `docs/knowledge-base/README.md`.
- Before changing models or routes, consult `docs/knowledge-base/requirements.md`, `GLOSSARY.md` and the relevant decisions in `docs/adr/`. The scaffold description and delivery order are historical. The author app lives in `dashboard/`.
- Keep feature code in `server/src/auth/`, `authors/`, `posts/` or `comments/` and shared code in `server/src/lib/`. Use the Prisma wrapper in `server/src/lib/prisma.ts` and `.js` extensions for relative NodeNext imports.
- Keep `docs/openapi.yaml`, server integration tests and both consumers aligned with API changes. Preserve the distinction between public published posts and owner-only `/api/me/posts` reads. Edits and publication changes require the current post version. Permanent post deletion cascades to comments.
- For backend acceptance, use the production and contract checks in `docs/backend-acceptance.md`. Its status describes the earlier backend milestone.

## Use git

Complete the work and verify it first, then ask the user whether to commit the
resulting changes. Do not ask about committing before starting the work, and do
not decide to commit on your own. Commit only after the user explicitly approves.

All commit messages must follow **Conventional Commits (Angular variant)**:

- required format: `<type>(<scope>): <subject>`
- `scope` is optional
- do not use merge commits (`Merge branch ...`) - they are blocked in CI

Examples:

- `feat(server): add posts CRUD routes`
- `docs(knowledge-base): add Odin Project API lessons and project spec`
- `fix(client): correct api proxy target`
- `chore(deps): bump prisma to 7.2.0`

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (`mariuszciaston/Blog-API`), managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
