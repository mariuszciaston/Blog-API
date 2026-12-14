# Blog-API

A Blog API milestone: public reading of published posts and their comments, token-based
login, authoring with ownership rules, and commenting by anonymous readers and signed-in
users. The React client in `client/` is still the scaffold demo; the API is the product.

## Quickstart

Prerequisites: Node 24 (see `server/.nvmrc`), npm, and a running local PostgreSQL.

1. **Install** from the repository root. The root lockfile is the one that matters:

   ```bash
   npm install
   ```

2. **Bootstrap the environment.** One repository-root `.env` serves Vite, Express, Prisma,
   and the tests:

   ```bash
   cp .env.example .env
   ```

   Fill in `DATABASE_URL`, `DATABASE_URL_TEST`, and a `JWT_SECRET` (generate one with
   `openssl rand -base64 32`).

3. **Create both databases** named in `.env` — the development database and the separate
   test database:

   ```bash
   createdb blog_api
   createdb blog_api_test
   ```

4. **Migrate and seed** the development database:

   ```bash
   npm run prisma:migrate -w server
   npm run prisma:seed -w server
   ```

5. **Develop.** `npm run dev` starts Express on :8080 and Vite on :5173; use
   `npm run db+dev` to start the local PostgreSQL service first. Vite proxies `/api` to the
   server in dev and preview.

6. **Test.** The suite runs against `DATABASE_URL_TEST`, applying migrations before it
   starts:

   ```bash
   npm run test -w server
   ```

   To build and run the production server instead: `npm run build` then `npm run start`.

## Demo credentials

`npm run prisma:seed -w server` idempotently creates two authors (and one published post
with comments):

| Email               | Password      |
| ------------------- | ------------- |
| `alice@example.com` | `password123` |
| `bob@example.com`   | `password123` |

## Try it

```bash
curl localhost:8080/api/health
curl -X POST localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"password123"}'
```

Send the returned token as `Authorization: Bearer <token>` on protected routes. The full
route map and the resolved decisions live in
[`docs/knowledge-base/requirements.md`](docs/knowledge-base/requirements.md).
