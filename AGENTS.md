# AGENTS.md

## Scope and simplicity

- Make the smallest change that solves the stated problem.
- Do not change unrelated files or configuration along the way.
- Before reporting, read your whole diff and remove anything you cannot justify by the task: duplicated or dead code, unrelated formatting and comment moves.
- If the work grows into several independent capabilities, propose splitting it into separate commits before continuing.
- When fixing a pattern, search the repository for other instances and fix them all, or list the remaining ones.

## Repo shape
- npm-workspaces monorepo, coordinated from the root with `concurrently`:
  - `client` — React 19, Vite 7, Tailwind 4, React Compiler.
  - `server` — Express 5, Prisma 7, PostgreSQL.
- Node 24 is pinned by `server/.nvmrc` (v24.22.0). Vitest + Supertest integration tests are configured for the server; no CI.
- Converted from the `Express-template-React` scaffold (see git history). The Blog API MVP is implemented: health, JWT auth, public reading of published posts, authoring with ownership, and comments (see `docs/knowledge-base/requirements.md`). `client/src/App.tsx` is still demo code. Vite proxies `/api` in dev and preview.

## Critical setup
- Install from the repo root with `npm install`; the root lockfile is the one that matters. Ignore the stale nested `client/package-lock.json` and `server/package-lock.json`.
- Prisma 7: the datasource URL comes from `server/prisma.config.ts` (backed by the repository-root `.env`), not `schema.prisma`. The client is generated to `server/generated/prisma` (gitignored) and uses `@prisma/adapter-pg`. Run `npm run prisma:generate -w server` before server typecheck/lint and after schema changes.
- Integration tests read `DATABASE_URL_TEST` from the root `.env`; `server/tests/globalSetup.ts` applies migrations to that database before the suite runs.

## Commands
- `npm run dev` — Express via `tsx --watch` on :8080 and Vite on :5173.
- `npm run db+dev` — start local PostgreSQL with `sudo service postgresql start`, then run dev.
- `npm run build` — Prisma generate, then server `tsc -p tsconfig.build.json` and client `tsc -b && vite build`.
- `npm run start` — production server + Vite preview; run `build` first.
- `npm run lint:fix` — both workspaces. There is no root `lint`, `type-check`, `test`, or `format:check`; use `npm run <script> -w server|client`.
- `npm run type-check -w server`; `npm run test -w server` runs the Vitest suite against `DATABASE_URL_TEST`; the client is type-checked by `npm run build -w client`.
- Prisma: `npm run prisma:<migrate|reset|seed|studio|deploy> -w server`.
- Root `npm run format` reformats the whole repo, including root files and generated Prisma output; prefer `npm run format -w server|client`.

## Environment / database
- One repository-root `.env` serves both workspaces: the four `VITE_*` port values, `DATABASE_URL`, `DATABASE_URL_TEST`, and `JWT_SECRET`. Vite reads it via `envDir: "../"`; `.env.example` documents it.
- `server/prisma.config.ts` loads the root `.env` via `../.env`, and `server/src/config/env.ts` resolves it from its own file location, so the process working directory does not matter. Bootstrap with `cp .env.example .env`.
- Database scripts target a local system PostgreSQL via sudo, not Docker.

## Known issues / leftovers
- The client demo (`client/src/App.tsx`) still fetches `/api`, which now returns `404`; the fruits placeholder was replaced by `/api/health`. The client is untouched until the UI milestone.
- `db:seed` points at missing `src/db/seed.ts` (use `prisma:seed`); `db:reset` calls invalid `service postgresql reset` (use `prisma:reset`); `db:wipe` hardcodes `db_name`.
- Client-side auth and routing are not implemented; `lucide-react` and `react-router-dom` are declared but unused. Session/Passport packages and the server-workspace environment example were removed.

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

## References
- `docs/knowledge-base/README.md` — the project's reference material (The Odin Project: API Basics, API Security, Project: Blog API).
- `docs/knowledge-base/requirements.md` is the project spec: the Prisma models, route map, JWT auth design, and the resolved decisions. Consult it before changing models or API routes.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (`mariuszciaston/Blog-API`), managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
