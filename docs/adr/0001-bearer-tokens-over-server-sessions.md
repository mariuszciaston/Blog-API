# Authenticate with bearer JWTs, not server sessions

The scaffold shipped `express-session`, Passport, and a Prisma session store, but the API only has to recognise a **User** across requests, for a browser client and a test suite. We chose a stateless bearer JWT: the token's subject is the **User**'s id, it lives seven days, a protected route reads it from the `Authorization` header, and verification re-reads the **User** so a deleted account loses access at once. Server-side sessions would have added shared state, a store dependency, and a cookie/CORS story for a milestone whose client is still a demo, so we accepted client-side logout and deferred cookies and refresh tokens.

## Considered options

- **Server sessions (`express-session` + a Prisma store)** — the scaffold default; rejected because it requires a session store and cookie handling the stateless API does not need.
- **Passport strategies** — extra indirection over the same JWT/session choices; rejected as ceremony without behaviour.
- **Cookies with refresh tokens** — more secure against token theft, but out of scope for the MVP and deferred to a later milestone.

## Consequences

- There is no server-side revocation list, so logout is the client discarding the token and a stolen token stays valid until it expires.
- Verification costs a user lookup on every protected request.
