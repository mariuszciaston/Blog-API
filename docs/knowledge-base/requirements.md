# Requirements — Blog API

The project spec from [`03-blog-api-project.md`](./03-blog-api-project.md), applied to this
repository. Read that lesson for the rationale; this file records the decisions and the
work items.

Lesson 1 ([`01-api-basics.md`](./01-api-basics.md)) supplies the conventions: resource-based
URIs, verbs for actions, nested collections, CORS. Lesson 2
([`02-api-security.md`](./02-api-security.md)) supplies the auth model: a token in an
`Authorization` header instead of a session cookie.

> **Status.** The decisions below are settled and implemented on the `Blog-API-MVP`
> branch. The open questions left unresolved by earlier drafts are resolved in place. The
> API exposes health, token auth, public post reading, authoring with ownership, and
> commenting; the integration suite covers the behaviour through the HTTP seam. The client
> stays a demo until the UI milestone. See [`../adr/`](../adr/) for the two decisions worth
> recording: bearer tokens instead of sessions, and the visibility-before-ownership
> status-code rule.

## 1. Where the repo is today

| Area    | State now                                                                                                                                                                                                        |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Express | `GET /api/health`; JWT auth under `/api/auth`; posts and comments under `/api/posts`. JSON body parsing and CORS are registered before the routers; a terminal `404` and one JSON error handler close the chain. |
| Prisma  | `User`, `Post`, and `Comment`, with password hash, timestamps, and listing indexes. The client is generated to `server/generated/prisma` and is part of the compiled build.                                      |
| Wire-up | Express imports Prisma; the seed and the server share the same client module.                                                                                                                                    |
| Deps    | `bcryptjs` and `jsonwebtoken` are used; `express-validator` is declared but unused. Session, Passport, and Prisma session-store packages are removed.                                                            |
| Tests   | Vitest + Supertest against a dedicated `DATABASE_URL_TEST` database. No CI.                                                                                                                                      |
| Client  | Unchanged Vite demo; it still fetches the removed `/api` placeholder. The client is untouched until the UI milestone.                                                                                            |

## 2. Data model

Keep the existing `Int` autoincrement IDs and `published Boolean @default(false)`.

### `User`

| Field                 | Notes                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `id`, `email`, `name` | `email` stays `@unique` and is the login identifier; `name` is required.                   |
| `passwordHash`        | Required. Hashed with `bcryptjs`; never returned in responses and never leaves the server. |
| `posts`, `comments`   | Back-relations.                                                                            |

### `Post`

| Field                    | Notes                                                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| `id`, `title`, `content` | `content` is required.                                                                          |
| `published`              | `@default(false)`. Public `GET` routes filter on it.                                            |
| `authorId`               | Drives ownership checks on write routes.                                                        |
| `createdAt`, `updatedAt` | Posts show a date; listings order by `createdAt desc`.                                          |
| `comments`               | Back-relation; comments cascade on delete.                                                      |
| Indexes                  | `[published, createdAt]` for the public listing, `[authorId, createdAt]` for own-post listings. |

### `Comment`

The second core resource.

| Field        | Notes                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         |                                                                                                                                                                             |
| `content`    | The name is `content`, consistent with `Post`.                                                                                                                              |
| `postId`     | `onDelete: Cascade`; deleting a post does not orphan its comments.                                                                                                          |
| `authorId`   | Optional. Set to the **User** when a signed-in user comments; `onDelete: SetNull`.                                                                                          |
| `authorName` | Optional anonymous display name. No email is collected. _Decision resolved: an anonymous comment needs a name, an email, both, or neither → optional name, never an email._ |
| `createdAt`  | Comments are chronological; needed for display and ordering.                                                                                                                |

A comment has either a registered author or an anonymous name, never both.

## 3. Route map

`/api` prefix stays, matching the Vite proxy.

| Method   | Path                                     | Access                 | Behaviour                                                                            |
| -------- | ---------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------ |
| `GET`    | `/api/health`                            | public                 | `{ "status": "ok" }`; replaces the fruit placeholder and touches no content.         |
| `GET`    | `/api/posts`                             | public                 | Published posts only, newest first.                                                  |
| `GET`    | `/api/posts/mine`                        | auth                   | The caller's own posts, drafts and published, newest first.                          |
| `GET`    | `/api/posts/:postId`                     | public                 | 404 when unpublished or missing.                                                     |
| `POST`   | `/api/posts`                             | auth                   | Author is the token subject; `published` defaults to false; `201`.                   |
| `PUT`    | `/api/posts/:postId`                     | auth + owner           | 403 if another author's published post; 404 if their draft or missing.               |
| `DELETE` | `/api/posts/:postId`                     | auth + owner           | `204`; cascades to comments.                                                         |
| `PATCH`  | `/api/posts/:postId/publish`             | auth + owner           | Sets `published` to an explicit boolean, idempotently — the "publish" button.        |
| `GET`    | `/api/posts/:postId/comments`            | public                 | 404 if the post is unpublished.                                                      |
| `POST`   | `/api/posts/:postId/comments`            | public (optional auth) | Accepts optional `authorName`; sets the author when a valid token is present; `201`. |
| `DELETE` | `/api/posts/:postId/comments/:commentId` | auth                   | Allowed for the comment author or the post author; `204`.                            |
| `POST`   | `/api/auth/login`                        | public                 | `email` + `password` → `{ token }`.                                                  |
| `GET`    | `/api/auth/me`                           | auth                   | Returns the caller's `id`, `email`, and `name`, to restore a session on reload.      |

Notes:

- Verbs follow the lesson's table: `POST` create, `GET` read, `PUT` update, `DELETE` delete. No verb-in-URL routes such as `/getPostComments`.
- Nested comments under `/posts/:postId/comments` mirror the lesson's example exactly.
- Unpublished posts are invisible to the public reader _and_ to anonymous comment listing, not just hidden in the UI.
- `/api/posts/mine` must be matched before `/api/posts/:postId`, or the literal `mine` is parsed as an identifier.
- `POST /api/auth/register` is **out of scope**: there is no self-registration, so it is not implemented.

## 4. Auth design

Follow the lesson's "keep it simple" recommendation.

- Login verifies `email` + `password` with `bcryptjs.compare`, then signs a JWT with `sub` = user id and a fixed **7-day** expiry. An unknown email and a wrong password return the same `401`, so login cannot enumerate accounts.
- Protected routes read `Authorization: Bearer <token>`; a mandatory `authenticate` middleware sets `req.user` and rejects missing, malformed, or expired tokens with `401`. An `optionalAuthenticate` variant lets a missing header mean anonymous but rejects a present-and-invalid token with `401`, so a stale token never silently degrades to an anonymous comment.
- Verification re-reads the user, so a deleted account's token stops working immediately.
- Authorization is separate from authentication: wrong owner → `403`, never `401`. See [ADR-0002](../adr/0002-visibility-before-ownership.md).
- No cookies and no `express-session` for this flow. `express-session`, `passport`, `passport-local`, and `@quixo3/prisma-session-store` are removed, not half-wired. See [ADR-0001](../adr/0001-bearer-tokens-over-server-sessions.md).
- The client stores the token in `localStorage` and attaches the header on every request; logout is client-side token removal. That work belongs to the deferred UI milestone.
- `JWT_SECRET` lives in the single repository-root `.env` (see §5) and must not be committed.

## 5. Prerequisites — resolved

The template defects that blocked the API work are fixed:

1. **Prisma is reachable from Express.** The client module now lives at `server/src/lib/prisma.ts`, inside `tsconfig.build.json`'s `include`, so the production build emits it.
2. **The environment file is unambiguous.** A single repository-root `.env` holds the `VITE_*` ports, `DATABASE_URL`, `DATABASE_URL_TEST`, and `JWT_SECRET`. `server/src/config/env.ts` resolves it from its own module location, so the working directory does not matter, and it loads without overwriting variables that are already set — which lets the test runner substitute the test database.
3. **Prisma is generated** after schema changes (`npm run prisma:generate -w server`); the client goes to `server/generated/prisma` (gitignored).
4. **The JWT package is installed** (`jsonwebtoken` + `@types/jsonwebtoken`); no Passport package is used.
5. **`express.json()` is registered** before the routers, so request bodies are parsed.
6. **A single JSON error handler** renders an `HttpError` as `{ error: { message } }` with optional field details, and answers anything unhandled with a generic `500` while logging it privately; a terminal not-found handler returns `404`. Routes perform their own existence checks and raise `HttpError`, so the planned central mapping of Prisma errors to `404`/`409` was dropped — every route checks first and none can raise a unique conflict. Express 5 forwards rejected async handlers automatically.
7. **CORS** still restricts to the Vite origin built from `VITE_CLIENT_*_PORT`; a second front-end would need its origin added.

## 6. Front-end scope — resolved

The lesson asks for two apps: a public reader and an authoring app. _Decision resolved: the
API is the milestone, so both front-ends are deferred._ This repo keeps its single
`client` as the demo; the reader and authoring UI arrive in a later milestone and both
consume this contract. Whichever client is built first, the reader must never render
unpublished posts even if the API is asked directly.

## 7. Deviations from the lesson

- **Monorepo, not three repos.** Already the repo's shape; the lesson explicitly allows either.
- **Prisma is already set up**, so the lesson's "design your models, then define them in Prisma" step is partly done; §2 extends it rather than replacing it.
- **Ports and env** come from the root `.env` (`VITE_*`), which the lesson does not cover.
- **No email verification, no refresh tokens, no roles** — the lesson does not require them and they are the main source of scope creep here.
- **Pagination, search, tags, rich text editor** — lesson mentions a rich text editor as optional; treat all of these as out of scope until the core routes and auth tests are green.

## 8. Test strategy

The suite proves the API from the outside, through one seam.

- **One seam.** The exported Express application is driven with Supertest against a real PostgreSQL test database. Tests never import route handlers, validators, or middleware directly, never assert internal call order, and never depend on the seed or on file execution order.
- **Isolation.** A dedicated `DATABASE_URL_TEST` keeps tests off development data. `server/tests/globalSetup.ts` applies the project's migrations before the suite runs; each test starts from truncated tables with restarted identities. Files run sequentially because they share the database.
- **Coverage.** Authentication (login, profile, mandatory and optional middleware), posts (public listing, single read, own listing, creation, update, deletion, publication, ownership and visibility), comments (listing, anonymous and registered creation, optional-auth rejection, deletion permissions, cascade), and health.
- **Not unit-tested separately.** Token signing, validation chains, middleware, and error mapping are observable through the HTTP seam; separate tests would bind the suite to implementation details. Expired-token behaviour is exercised by signing an already-expired token.
- **Fixtures.** Test helpers create users, posts, and comments directly through the database client, and a login helper returns the authorization header for a factory user. The seed is reserved for humans and manual smoke testing.
- **Manual verification.** The automated run is complemented by a production-build smoke test: start the compiled server, hit health, log in, create and publish a post, comment anonymously, confirm a foreign-ownership `403`/`404`, then delete.

## 9. Definition of done

- `GET /api/posts` returns only published posts to anonymous callers.
- An author can create, edit, delete, publish and unpublish their own posts; a second user gets `403` on someone else's published post and `404` on their draft.
- Anyone can read comments on a published post and post a comment; deletion is restricted to the comment author and the post author.
- Tokens are verified on every protected route, with expiry enforced.
- `npm run type-check -w server`, `npm run lint -w server`, `npm run build`, and `npm run test -w server` pass, and the production server actually serves the API.
