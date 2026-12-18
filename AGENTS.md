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
- Node 24 is pinned by `server/.nvmrc` (v24.22.0). No tests or CI are configured.
- Work-in-progress conversion from the `Express-template-React` scaffold (see git history). The only API route is a placeholder `GET /api` returning fruits; `client/src/App.tsx` is demo code; the Prisma schema is not wired into Express. Vite proxies `/api` in dev and preview.

## Critical setup
- Install from the repo root with `npm install`. `npm ci` currently fails because the root lock predates the recent package.json changes; `npm install` regenerates it. Ignore the stale nested `client/package-lock.json` and `server/package-lock.json`.
- Prisma 7: the datasource URL comes from `server/prisma.config.ts` (backed by `server/.env`), not `schema.prisma`. The client is generated to `server/generated/prisma` (gitignored) and uses `@prisma/adapter-pg`. Run `npm run prisma:generate -w server` before server typecheck/lint and after schema changes.

## Commands
- `npm run dev` — Express via `tsx --watch` on :8080 and Vite on :5173.
- `npm run db+dev` — start local PostgreSQL with `sudo service postgresql start`, then run dev.
- `npm run build` — Prisma generate, then server `tsc -p tsconfig.build.json` and client `tsc -b && vite build`.
- `npm run start` — production server + Vite preview; run `build` first.
- `npm run lint:fix` — both workspaces. There is no root `lint`, `type-check`, `test`, or `format:check`; use `npm run <script> -w server|client`.
- `npm run type-check -w server`; the client is type-checked by `npm run build -w client`.
- Prisma: `npm run prisma:<migrate|reset|seed|studio|deploy> -w server`.
- Root `npm run format` reformats the whole repo, including root files and generated Prisma output; prefer `npm run format -w server|client`.

## Environment / database
- Vite reads env from the repo-root `.env` (`envDir: "../"`); `.env.example` defines the dev/prod ports.
- Prisma CLI and `server/lib/prisma.ts` read `server/.env` (`dotenv/config`); put `DATABASE_URL` there. Bootstrap with `cp .env.example .env` and `cp server/.env.example server/.env`.
- `server/src/server.ts` calls `dotenv.config({ path: "../../.env" })`, which resolves outside the repo when npm runs in `server/`. Port vars from the root `.env` are therefore ignored by the server (defaults :8080 dev / :8081 prod); export them or fix the path.
- `db:start`, `db:stop`, `db:status` and `db:reset` manage the local PostgreSQL service via sudo. `db:reset` restarts it. `db:wipe` runs `prisma:reset`, which deletes data and reapplies migrations to the configured development database after confirmation.

## Known template breakage
- `npm run start -w server` runs `dist/src/server.js`, but the build emits `dist/server.js`; production start fails with `MODULE_NOT_FOUND`.
- `npm run type-check -w server` fails in `prisma/seed.ts` because NodeNext requires `.js` extensions on relative ESM imports. Server lint also fails because `lib/` is not in `tsconfig.json`'s `include`.
- `npm run lint -w client` fails because `eslint.config.js` points Tailwind at missing `src/styles/index.css`; the actual stylesheet is `src/index.css`.
- `tsconfig.build.json` compiles only `src/`. `server/lib` and `server/prisma` are not emitted to `dist`; move Prisma code under `src/` or extend the build config before importing it from Express.
- Auth/session/passport, lucide-react, and react-router-dom are declared but unused in code; no auth or routing is implemented. `SESSION_SECRET`, `ADMIN_PASSWORD`, and `CLOUDINARY_URL` remain commented placeholders in `server/.env.example`.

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
- `docs/knowledge-base/requirements.md` is the project spec: target Prisma models, route map, JWT auth design, and the prerequisites to fix before adding routes. Consult it before changing models or API routes.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (`mariuszciaston/Blog-API`), managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
