# Backend acceptance for #25

**Frontend work remains blocked.** Local checks passed on 2026-12-18 against
`d297ddf` plus the #25 changes. GitHub listed no pull request for
`Blog-API-MVP-Astra-6.3`. Before starting either frontend, record the PR link,
tested commit and successful CI checks here. Repeat local acceptance if the
backend changes.

## Local results

A clean checkout used Node 24.22.0 and a disposable PostgreSQL 18.7 cluster.
The [integration test commands](../README.md#server-integration-tests) passed
with a dedicated loopback `blog_test` database. All five migrations applied
to an empty database. A second deploy found no pending migrations.

| Check | Observed result |
| --- | --- |
| Installation and compilation | `npm ci`, Prisma generation, both type checks, workspace lint and `npm run build` passed. |
| Vitest and Supertest | 71 tests passed across 13 files, including database target guards, both CORS preflights, field validation, malformed JSON, body limits and both configurable rate limits. |
| Production | `npm run start -w server` served HTTP from the compiled entry point. Both configured origins received their own CORS header. An unrelated origin received none. |
| Contract | A one-off HTTP run matched all 14 successful operations below against [OpenAPI](openapi.yaml), including JSON request bodies, response schemas and empty deletions. Observed JSON errors matched the error schema. |

## Repeating the production check

Use an empty disposable database after the integration tests. Set
`DATABASE_URL` explicitly to that test target **only for the production check**.
The CLI and production server read `DATABASE_URL` directly. Set the port,
origins, JWT secret and seed credentials from [the example](../server/.env.example).
Use login and comment limits of 4 and 5 respectively within a 15-minute window
to reproduce the rate checks. Run `npm run prisma:deploy -w server`, run
`npm run prisma:seed -w server` twice, then use the
[author commands](../README.md#author-accounts) to create a second author.
Start the compiled server and use the following sequence. Paths omit `/api`.
Use the login token as a Bearer credential for private reads, post writes,
signed comments and deletions. Omit it for guest submissions. Each successful
JSON response used `data`.

| Operations | Observations with two authors and a guest |
| --- | --- |
| POST /auth/login, GET /auth/me | Both authors signed in. The profile returned the current private email. |
| POST /posts, GET /me/posts, GET /me/posts/{postId} | The new draft returned 201, version 1 and null publishedAt. It appeared in the owner's list and detail. Another author received 404 on private detail. |
| GET /posts, GET /posts/{postId} | The draft was absent from the feed and returned 404 even with its owner's token. |
| PATCH /posts/{postId}/publish, PUT /posts/{postId} | Publishing advanced to version 2. Repeating the same state at version 2 changed nothing. Two simultaneous replacements at version 2 yielded one 200 and one 409. The article immediately showed the winning version 3 content. |
| POST /posts/{postId}/comments, GET /posts/{postId}/comments | Three submissions returned 201. The discussion showed Anonymous without a badge, the post author and the second author in order. CLI rename updated the earlier article, feed and signed comment. CLI email change and reseeding preserved access. |
| GET /me/posts/{postId}/comments, DELETE /posts/{postId}/comments/{commentId} | After unpublishing, public discussion returned 404. The owner saw three comments and removed the guest comment with an empty 204. Republication restored two comments and the first publication timestamp. |
| DELETE /posts/{postId} | The other author received 403 while published. After the reset checks below, the owner received an empty 204. Private detail and public discussion returned 404. The disposable database contained zero comments. |

Before the final deletion, reset the owner's password through the CLI.
The old token returned 401 on profile and comment submission without creating
a guest comment. The other author's token still worked. Old credentials failed
and the new password issued a working token. A fifth login returned 429.
A fifth comment attempt as a guest succeeded and a sixth returned 429.
The discussion then contained three comments. An invalid draft returned 400 with `error.fields`.
After deletion, restarting against a nonexistent database on the disposable
cluster returned 500 on the feed with only `error.message` set to
`Internal server error`.
