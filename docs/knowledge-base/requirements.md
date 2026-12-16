# Blog API requirements

This is the target design for [The Odin Project's Blog API assignment](./03-blog-api-project.md).
See the [glossary](../../GLOSSARY.md) for domain terms. The current scaffold serves a fruit demo.
**Complete and verify the backend before starting either frontend.**

## Delivery order

1. Repair the scaffold and establish the server structure.
2. Set up Vitest, Supertest, isolated PostgreSQL tests and GitHub Actions.
3. Build the Prisma schema, migrations and seed.
4. Implement the author management CLI.
5. Implement authentication and authorization.
6. Implement post ownership, editing and publication.
7. Implement comments and moderation.
8. Complete API hardening and the version-controlled OpenAPI specification.
9. Pass the backend acceptance checks below.
10. Build the public blog in `client/`.
11. Build the author dashboard in `admin/`.
12. Prepare for deployment. Hosting, Docker, custom domains and automated deployment are outside the backend milestone.

## Backend foundations

Use Node 24, npm workspaces, Express 5, TypeScript, Prisma 7 and PostgreSQL.
Group routes, validation and business logic by feature under `server/src/` in
`auth/`, `authors/`, `posts/` and `comments/`. Share middleware and infrastructure
through `middleware/` and `lib/`. Use Prisma directly. Export the Express app
from `app.ts` for Supertest and start the listener in `server.ts`.

Complete these tasks before adding routes.

- Reconcile the root lockfile with `npm install` so CI can use `npm ci`. Use the root workspace lockfile.
- Bring the Prisma client wrapper under `src/lib/`, update the seed import and use NodeNext-compatible
  `.js` import paths. Keep the PostgreSQL adapter. Run `npm run prisma:generate -w server` before
  type checks and lint, and after schema changes. Ensure the build includes the generated client and
  the production start command points to the emitted entry point.
- Fix environment loading relative to the intended files. Validate required configuration at startup.
  Supply matching example files without secrets. Keep actual environment files out of version control.
- Use `jsonwebtoken` with its types, `bcryptjs` and `express-validator`. Remove unused Passport,
  session middleware, Prisma session storage and their associated types.
- Register size-limited JSON parsing before routes and one JSON error handler after them.
  Allow both configured frontend origins through CORS. Replace the placeholder fruit endpoint.

| Configuration      | Purpose                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Root `.env`        | Public Vite settings and shared frontend ports                                                                          |
| `server/.env`      | Server ports, allowed origins, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, rate limits and initial seed credentials |
| `server/.env.test` | Isolated test settings including `TEST_DATABASE_URL`                                                                    |

Keep Vite's development and preview proxies aligned with the server ports.
Prisma CLI and the application must use the same database for the selected environment.

## Data model and invariants

Start with a clean development database. The scaffold's Alice account, sample post and legacy rows
need no backfill. Keep auto-incrementing integer IDs and use UTC ISO 8601 timestamps in API responses.

| Model                      | Fields                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `Author` (replaces `User`) | `id`, unique `email`, required `name`, `passwordHash`, `tokenVersion`                                                                    |
| `Post`                     | `id`, `authorId`, `title`, `content`, `published` (default false), nullable `publishedAt`, `createdAt`, `updatedAt`, concurrency version |
| `Comment`                  | `id`, `postId`, `content`, nullable `authorId`, optional guest `authorName`, `createdAt`                                                 |

### Authors

Only authors have accounts. Every author can publish and permanently owns the posts they create.
There are no roles, ownership transfers, global moderators, reader accounts, public registration
or account deactivation. See [ADR 0001](../adr/0001-author-only-accounts.md).

- When the author table is empty, seed exactly one author named Mariusz using
  `SEED_AUTHOR_EMAIL` and `SEED_AUTHOR_PASSWORD`. Otherwise skip creation, even after an email
  change. Never overwrite credentials, create demo posts or log passwords or hashes.
- Provide interactive `npm run author:create -w server` and `npm run author:reset-password -w server`
  commands. Manage display names and email addresses through the CLI as well.
- Trim and lowercase email at creation, update and login. Preserve password input exactly.
  Hash passwords with bcryptjs. Keep email private and never return password hashes.
- Display names are required for authors, may repeat and are at most 50 characters.
  Resolve current names for all posts and signed-in comments, including older ones.

### Posts

- Require a nonblank title (up to 200 characters) and nonblank plain-text content
  (up to 100,000 characters) even for a draft. Preserve line breaks.
- Always create a draft. Only its author can see it. Only the owner can edit, publish,
  unpublish or delete a post. Edits to published posts go live immediately.
- Set `publishedAt` only on first publication. Unpublishing hides the post and its comments,
  preserves the discussion for owner moderation and stops all new comments. Republishing
  restores visibility and the original feed position. See [ADR 0002](../adr/0002-first-publication-date.md).
- Order the public feed by `publishedAt` descending. Include ID, title, author attribution,
  first publication date, comment count and an excerpt of up to 250 characters from the
  current body. Return full content on the detail route.
- Order the owner's list by `updatedAt` descending. Include ID, title, publication status,
  last modification time and comment count.
- Use optimistic locking for edits and publication changes. Return a version on owner reads
  and successful updates. Check the submitted version and increment the stored version
  atomically with each change. Reject stale updates with `409` so the editor can offer a reload.
- Deletion permanently removes the post and all its comments through a database cascade.

### Comments

- Anyone may comment on a published post. Require nonblank plain text up to 2,000 characters.
  Return one flat list ordered by `createdAt` ascending. Comments cannot be edited.
- Guests may provide an optional display name up to 50 characters. Show “Anonymous” when
  omitted. Collect no guest email. Guests cannot delete comments or receive badges.
- For authenticated submissions derive identity from the token. Use the current author name
  and distinguish “Post author” from other signed-in authors. Never infer a badge from a name.
- On a published post, only the post owner and the signed-in author of the comment may
  delete it. While unpublished, only the post owner may read or delete existing comments.
  A comment must belong to the post in its URL.

## Authentication

Look up the normalized email and verify the password with `bcryptjs.compare`. Issue a JWT carrying the
author ID in `sub`, the current `tokenVersion` and an expiry. Default `JWT_EXPIRES_IN` to `24h`.
Send `Authorization: Bearer <token>`. Verify signature, expiration and the author's current
token version before accepting an identity.

Resetting a password increments the version in the same transaction, invalidating all earlier
tokens. Ordinary logout only removes the local token. Other copies remain valid until expiry
or password reset. See [ADR 0003](../adr/0003-password-reset-token-invalidation.md).
No session cookies, refresh tokens, email verification or web-based password recovery.

## HTTP contract

All paths below include the `/api` prefix. Public reads always exclude drafts, even for
their owners. Use the private routes to retrieve drafts and moderate hidden discussions.

| Method | Path                                     | Access and behavior                                                                               |
| ------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/login`                        | Public. Accept `email` and `password`. Return `data.token`.                                       |
| GET    | `/api/auth/me`                           | Signed in. Return own ID, name and email.                                                         |
| GET    | `/api/posts`                             | Public feed of published posts.                                                                   |
| GET    | `/api/posts/:postId`                     | Public detail of a published post.                                                                |
| GET    | `/api/me/posts`                          | Signed in. List own posts in both states.                                                         |
| GET    | `/api/me/posts/:postId`                  | Owner only. Get an editable post.                                                                 |
| GET    | `/api/me/posts/:postId/comments`         | Owner only. List comments in either state.                                                        |
| POST   | `/api/posts`                             | Signed in. Create a draft from `title` and `content`.                                             |
| PUT    | `/api/posts/:postId`                     | Owner only. Replace both `title` and `content`.                                                   |
| PATCH  | `/api/posts/:postId/publish`             | Owner only. Set `published` to an explicit Boolean. Repeating the desired state never toggles it. |
| DELETE | `/api/posts/:postId`                     | Owner only. Permanently delete the post and discussion.                                           |
| GET    | `/api/posts/:postId/comments`            | Public. List comments on a published post.                                                        |
| POST   | `/api/posts/:postId/comments`            | Published posts only. Accept `content` and optional guest `authorName`.                           |
| DELETE | `/api/posts/:postId/comments/:commentId` | Signed in. Apply the comment deletion rules above.                                                |

For comment submission, an absent token means guest. An invalid or expired token returns
`401` without creating a guest comment. Reject unknown request fields. Derive ownership,
identity and timestamps on the server. Keep the concurrency version distinct from editable content.

Return `{ "data": ... }` for single resources and collections. Use `201` for newly created posts
and comments, `200` for login, reads and updates, and `204` with no body for deletions.
All errors use `error.message`. Validation errors can also identify individual fields.

```json
{
  "error": {
    "message": "Validation failed",
    "fields": { "title": "Title is required" }
  }
}
```

| Status | Meaning                                                                                                                                        |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | Malformed input, invalid values or unknown fields                                                                                              |
| 401    | Invalid credentials, invalid submitted token or missing authentication on a protected route                                                    |
| 403    | Denied action on a visible resource, such as editing another author's published post                                                           |
| 404    | Missing or hidden resource, including another author's draft, a post outside the requested private collection or a mismatched post and comment |
| 409    | Stale post update                                                                                                                              |
| 413    | Request exceeds the body size limit                                                                                                            |
| 429    | Login or comment submission exceeds its configured rate limit                                                                                  |
| 500    | Unexpected server failure without internal details                                                                                             |

Apply configurable rate limits to login and comment submission. Allow valid content within
the documented limits when configuring the JSON body size. Maintain OpenAPI in version control
with all paths, authentication requirements, request and response schemas, and errors.

## Backend acceptance checks

Develop each behavior with a failing Vitest test, the smallest passing implementation and
refactoring as needed. Exercise HTTP behavior with Supertest and an isolated PostgreSQL
database. Apply migrations and use controlled fixtures. Refuse test setup or cleanup if
the test target is missing or could point to development or production. Never fall back
to the regular database. Use the test target for Prisma CLI operations and runtime queries.

Frontend work begins only when all of these checks pass.

- Fresh migrations, repeated seeding, author creation, profile updates and password reset work.
- Tests cover every route, token expiry and invalidation, guest attribution, two-author access
  boundaries, hidden drafts, validation, rate limiting, stale edits, publication history,
  comment moderation and cascading deletion.
- GitHub Actions passes on pull requests with dependency installation, Prisma generation,
  PostgreSQL migrations, type checks, lint, tests and a production build.
- The production server starts from the compiled output and serves the API.
  OpenAPI matches the implemented behavior.

## Frontends after backend acceptance

Build two independent React applications in the same monorepo. Both use responsive layouts,
keyboard-accessible forms and controls, and explicit loading, empty and error states.
Store each application's JWT in its own origin's `localStorage`, restore identity through
`GET /api/auth/me` and remove the local token on logout. Separate origins require separate logins.

- **Public blog** (`client/`). Show the feed and full articles at numeric URLs such as
  `/posts/42`. Support guest comments, discreet author login, authenticated badges and
  permitted comment deletion. Never render drafts.
- **Author dashboard** (`admin/`). Require login. Offer All posts, Drafts and Published filters,
  post actions and comment moderation. Provide private previews matching the public presentation.
  Use explicit save, publish and unpublish actions. Warn before leaving with unsaved edits.
- Confirm publishing, unpublishing, comment deletion and permanent post deletion.
  Include the affected comment count in the post deletion confirmation.

Defer pagination until the core API and authentication tests pass. Keep search, tags, slugs,
rich text, Markdown, HTML authoring, uploads, syntax highlighting, autosave, scheduling,
archiving, soft deletion, nested replies, reactions, voting, CAPTCHA, automated spam detection
and Swagger UI outside the initial scope.
