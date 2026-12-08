# Requirements — Blog API

The project spec from [`03-blog-api-project.md`](./03-blog-api-project.md), applied to this
repository. Read that lesson for the rationale; this file records the decisions and the
work items.

Lesson 1 ([`01-api-basics.md`](./01-api-basics.md)) supplies the conventions: resource-based
URIs, verbs for actions, nested collections, CORS. Lesson 2
([`02-api-security.md`](./02-api-security.md)) supplies the auth model: a token in an
`Authorization` header instead of a session cookie.

## 1. Where the repo is today

| Area    | State                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------- |
| Express | One placeholder route, `GET /api` → `{ fruits: [...] }`. `express.json()` is not registered.                         |
| Prisma  | `User` and `Post` only. No `Comment`, no timestamps, no password field.                                              |
| Wire-up | Express never imports Prisma. `server/lib/prisma.ts` sits outside `src/`, so `tsconfig.build.json` does not emit it. |
| Deps    | `bcryptjs` and `express-validator` are installed. `jsonwebtoken` and `passport-jwt` are **not**.                     |
| CORS    | Locked to a single origin built from `VITE_CLIENT_*_PORT`.                                                           |
| Client  | Vite demo fetching `/api`; React Router and lucide are installed but unused.                                         |

## 2. Data model targets

Keep the existing `Int` autoincrement IDs and `published Boolean @default(false)`.

### `User`

| Field                 | Notes                                                                                                                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `email`, `name` | Already present; `email` stays `@unique` and is the login identifier.                                                                                                                                      |
| `passwordHash`        | **Missing.** The lesson assumes authors and optionally normal accounts; a minimal user model with credentials is what makes route protection possible. Hash with `bcryptjs`. Never return it in responses. |
| `posts`               | Existing relation.                                                                                                                                                                                         |

### `Post`

| Field                    | Notes                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| `id`, `title`, `content` | Already present.                                                                                        |
| `published`              | Existing. Public `GET` routes must filter on it.                                                        |
| `authorId`               | Existing. Drives ownership checks on write routes.                                                      |
| `createdAt`, `updatedAt` | **Missing.** The lesson asks whether posts show a date; answer yes, order listings by `createdAt desc`. |
| `comments`               | New back-relation.                                                                                      |

### `Comment`

New model — the lesson's second core resource.

| Field                   | Notes                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                    |                                                                                                                                                                     |
| `content` / `body`      | Pick one name and stay consistent with `Post`.                                                                                                                      |
| `postId`                | `onDelete: Cascade` — deleting a post should not orphan comments.                                                                                                   |
| `authorUser` (optional) | Set when a logged-in user comments.                                                                                                                                 |
| `authorName` (optional) | Anonymous commenters leave a display name. **Open decision:** require a name, an email, both, or neither. Current lean: optional `authorName`, no email collection. |
| `createdAt`             | Comments are chronological; this is needed for display and ordering.                                                                                                |

## 3. Route map

`/api` prefix stays, matching the existing placeholder and the Vite proxy.

| Method   | Path                                     | Access       | Behaviour                                                                       |
| -------- | ---------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| `GET`    | `/api/posts`                             | public       | Published posts only, newest first.                                             |
| `GET`    | `/api/posts/:postId`                     | public       | 404 when unpublished or missing.                                                |
| `POST`   | `/api/posts`                             | auth         | Author is the token subject; `published` defaults to false.                     |
| `PUT`    | `/api/posts/:postId`                     | auth + owner | 403 if not the author.                                                          |
| `DELETE` | `/api/posts/:postId`                     | auth + owner | Cascades to comments.                                                           |
| `PATCH`  | `/api/posts/:postId/publish`             | auth + owner | Toggles or sets `published` — this is the authoring app's "publish" button.     |
| `GET`    | `/api/posts/:postId/comments`            | public       | 404 if the post is unpublished.                                                 |
| `POST`   | `/api/posts/:postId/comments`            | public       | Accepts optional `authorName`; sets `authorUser` when a valid token is present. |
| `DELETE` | `/api/posts/:postId/comments/:commentId` | auth         | Allowed for the comment author or the post author.                              |
| `POST`   | `/api/auth/login`                        | public       | `email` + `password` → `{ token }`.                                             |
| `GET`    | `/api/auth/me`                           | auth         | Optional but useful for restoring a session on reload.                          |
| `POST`   | `/api/auth/register`                     | public       | Optional. Only needed if normal user accounts are in scope.                     |

Notes:

- Verbs follow the lesson's table: `POST` create, `GET` read, `PUT` update, `DELETE` delete. No verb-in-URL routes such as `/getPostComments`.
- Nested comments under `/posts/:postId/comments` mirror the lesson's example exactly.
- Unpublished posts must be invisible to the public reader _and_ to anonymous comment listing, not just hidden in the UI.

## 4. Auth design

Follow the lesson's "keep it simple" recommendation.

- Login verifies `email` + `password` with `bcryptjs.compare`, then signs a JWT (`sub` = user id, `exp` set, e.g. `1h`–`7d`).
- Protected routes read `Authorization: Bearer <token>`; `verifyToken` middleware sets `req.user` (id + email) and rejects malformed/expired tokens with `401`.
- Authorization is separate from authentication: wrong owner → `403`, never `401`.
- No cookies, no `express-session` for this flow. `express-session`, `passport`, `passport-local`, and `@quixo3/prisma-session-store` are currently installed but **should not be used** for the API — leave or remove them deliberately, do not half-wire both.
- Client stores the token in `localStorage` and attaches the header on every request; logout is client-side token removal. The lesson flags cookies/refresh tokens as a later, more secure alternative — out of scope.
- `JWT_SECRET` goes in `server/.env` (see the dotenv caveat in §5) and must not be committed. `server/.env.example` already has commented placeholders for secrets; add `JWT_SECRET` there.

## 5. Prerequisites — fix before writing routes

These are existing template defects that block the API work. From `AGENTS.md` and the code:

1. **Prisma is unreachable from Express.** `server/lib/prisma.ts` imports `../generated/prisma/client`, and `tsconfig.build.json` only compiles `src/`. Move it to `server/src/lib/prisma.ts` (adjusting the generated-client path to `../../generated/prisma/client`) and update the import in `server/prisma/seed.ts`, or extend the build config. Without this, dev works and production build silently lacks Prisma.
2. **`dotenv` points outside the repo.** `server/src/server.ts` calls `dotenv.config({ path: "../../.env" })`; with npm running the script from `server/`, that resolves to the parent of the repo. `JWT_SECRET` placed in the root `.env` will never load. Resolve to `../.env` (repo root), or standardise on `server/.env` — but decide one location, because `prisma.config.ts` and `lib/prisma.ts` already read `server/.env`.
3. **Await `prisma:generate`** after every schema change; the client is generated to `server/generated/prisma` and is gitignored.
4. **Install the JWT package** (`jsonwebtoken` + `@types/jsonwebtoken`). `passport-jwt` only if Passport is genuinely adopted.
5. **Register `express.json()`** before the routers, or all `POST`/`PUT` bodies are `undefined`.
6. **Error handling.** Express 5 forwards rejected promises from async handlers to the error middleware automatically, so a single JSON error handler is enough. Return `{ error: { message } }` consistently so the client never parses HTML.
7. **CORS** already restricts to the Vite origin; keep it, and remember the second front-end (if built) needs its origin added.

## 6. Front-end scope

The lesson asks for two apps: a public reader and an authoring app. This repo has one `client`.

**Open decision:** single client with an `/admin` route group behind a token check, versus a second workspace (`admin/`). Leaning single client first — the API is the point of the exercise and `react-router-dom` is already installed. Whichever is chosen, the reader must never render unpublished posts even if the API is asked directly.

## 7. Deviations from the lesson

- **Monorepo, not three repos.** Already the repo's shape; the lesson explicitly allows either.
- **Prisma is already set up**, so the lesson's "design your models, then define them in Prisma" step is partly done; §2 extends it rather than replacing it.
- **Ports and env** come from the root `.env` (`VITE_*`), which the lesson does not cover.
- **No email verification, no refresh tokens, no roles** — the lesson does not require them and they are the main source of scope creep here.
- **Pagination, search, tags, rich text editor** — lesson mentions a rich text editor as optional; treat all of these as out of scope until the core routes and auth tests are green.

## 8. Definition of done

- `GET /api/posts` returns only published posts to anonymous callers.
- An author can create, edit, delete, publish and unpublish their own posts; a second user gets `403` on someone else's post.
- Anyone can read comments on a published post and post a comment; deletion is restricted.
- Tokens are verified on every protected route, with expiry enforced.
- `npm run build` and `npm run type-check -w server` pass, and the production server actually serves the API.
